import { afterEach, describe, expect, it, vi } from 'vitest'
import { meshyCredits, openaiCost } from '@/lib/usage/pricing'
import { parseOpenAIBody, parseOpenAISSE } from '@/lib/usage/parse'
import { summarizeUsage, type CostSummaryRow } from '@/lib/usage/summary'
import type { UsageEvent } from '@/lib/usage/record'

const recorded: Array<UsageEvent | Promise<UsageEvent | null>> = []
vi.mock('@/lib/usage/record', () => ({ recordUsage: (e: UsageEvent | Promise<UsageEvent | null>) => recorded.push(e) }))

describe('openaiCost', () => {
  it('prices dated snapshots by longest prefix (mini is not billed as 4o)', () => {
    expect(openaiCost('gpt-4o-mini-2024-07-18', { inputTokens: 1e6, outputTokens: 1e6 })).toBeCloseTo(0.75)
    expect(openaiCost('gpt-4o-2024-08-06', { inputTokens: 1e6, outputTokens: 0 })).toBeCloseTo(2.5)
  })

  it('bills gpt-image text input, image input, and output at separate rates', () => {
    const cost = openaiCost('gpt-image-1', { inputTokens: 1000, imageInputTokens: 400, outputTokens: 1056 })
    expect(cost).toBeCloseTo((600 * 5 + 400 * 10 + 1056 * 40) / 1e6)
  })

  it('returns 0 for unknown models', () => {
    expect(openaiCost('some-future-model', { inputTokens: 5000, outputTokens: 5000 })).toBe(0)
  })
})

describe('meshyCredits', () => {
  it('follows the Meshy pricing table', () => {
    expect(meshyCredits('text-to-3d-preview', {})).toBe(20)
    expect(meshyCredits('text-to-3d-preview', { ai_model: 'meshy-5' })).toBe(5)
    expect(meshyCredits('image-to-3d', { should_texture: false })).toBe(20)
    expect(meshyCredits('image-to-3d', { ai_model: 'meshy-5' })).toBe(15)
  })
})

describe('OpenAI usage parsing', () => {
  it('reads chat-completions and embeddings usage', () => {
    expect(parseOpenAIBody({ model: 'gpt-4o-mini', usage: { prompt_tokens: 10, completion_tokens: 5 } }).usage).toMatchObject({
      inputTokens: 10,
      outputTokens: 5,
    })
    const emb = parseOpenAIBody({ data: [{ embedding: [0.1] }], model: 'text-embedding-3-small', usage: { prompt_tokens: 7, total_tokens: 7 } })
    expect(emb.usage).toMatchObject({ inputTokens: 7, outputTokens: 0, images: undefined })
  })

  it('reads the Responses API stream completion event', () => {
    const sse = [
      'event: response.output_text.delta',
      'data: {"type":"response.output_text.delta","delta":"Hi"}',
      '',
      'event: response.completed',
      'data: {"type":"response.completed","response":{"model":"gpt-4o-mini","usage":{"input_tokens":42,"output_tokens":8}}}',
      '',
    ].join('\n')
    expect(parseOpenAISSE(sse)).toEqual({ model: 'gpt-4o-mini', usage: expect.objectContaining({ inputTokens: 42, outputTokens: 8 }) })
  })

  it('reads the final usage chunk of a chat stream', () => {
    const sse = [
      'data: {"model":"gpt-4o-mini","choices":[{"delta":{"content":"a"}}]}',
      'data: {"model":"gpt-4o-mini","choices":[],"usage":{"prompt_tokens":3,"completion_tokens":1}}',
      'data: [DONE]',
    ].join('\n')
    expect(parseOpenAISSE(sse).usage).toMatchObject({ inputTokens: 3, outputTokens: 1 })
  })
})

describe('trackedOpenAIFetch', () => {
  afterEach(() => {
    recorded.length = 0
    vi.restoreAllMocks()
  })

  it('passes a streamed body through intact and records its usage', async () => {
    const { trackedOpenAIFetch } = await import('@/lib/usage/openai')
    const sse = 'data: {"model":"gpt-4o-mini","choices":[],"usage":{"prompt_tokens":1000,"completion_tokens":500}}\n\ndata: [DONE]\n\n'
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(sse, { headers: { 'content-type': 'text/event-stream' } }))

    const res = await trackedOpenAIFetch('lore-chat')('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      body: JSON.stringify({ model: 'gpt-4o-mini', stream: true }),
    })
    expect(await res.text()).toBe(sse)

    const event = await recorded[0]
    expect(event).toMatchObject({ provider: 'openai', feature: 'lore-chat', inputTokens: 1000, outputTokens: 500, ok: true })
    expect(event?.costUsd).toBeCloseTo((1000 * 0.15 + 500 * 0.6) / 1e6)
  })

  it('records failed requests without cost', async () => {
    const { trackedOpenAIFetch } = await import('@/lib/usage/openai')
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{"error":{}}', { status: 429 }))
    const res = await trackedOpenAIFetch('narrate')('https://api.openai.com/v1/responses', {
      method: 'POST',
      body: JSON.stringify({ model: 'gpt-4o-mini' }),
    })
    expect(res.status).toBe(429)
    expect(await recorded[0]).toMatchObject({ feature: 'narrate', model: 'gpt-4o-mini', ok: false, costUsd: 0 })
  })
})

describe('summarizeUsage', () => {
  const row = (over: Partial<CostSummaryRow>): CostSummaryRow => ({
    day: '2026-12-18',
    provider: 'openai',
    feature: 'narrate',
    model: 'gpt-4o-mini',
    unit_type: null,
    calls: 1,
    failures: 0,
    input_tokens: 0,
    output_tokens: 0,
    units: 0,
    cost_usd: 0,
    ...over,
  })

  it('rolls rows up by provider and feature and fills empty days', () => {
    const s = summarizeUsage(
      [
        row({ calls: 3, input_tokens: 100, output_tokens: 50, cost_usd: 0.01 }),
        row({ day: '2026-12-17', calls: 2, failures: 1, cost_usd: 0.02 }),
        row({ provider: 'meshy', feature: 'image-to-3d', model: 'latest', unit_type: 'credits', units: 30, cost_usd: 0.6 }),
      ],
      3,
      new Date('2026-12-18T12:00:00Z'),
    )
    expect(s.totals).toEqual({ cost: 0.63, calls: 6, failures: 1, tokens: 150 })
    expect(s.daily.map((d) => d.day)).toEqual(['2026-12-16', '2026-12-17', '2026-12-18'])
    expect(s.daily[0]).toEqual({ day: '2026-12-16', cost: 0, calls: 0 })
    expect(s.providers.map((p) => p.provider)).toEqual(['meshy', 'openai'])
    expect(s.providers[0].units).toEqual({ credits: 30 })
    expect(s.features.find((f) => f.feature === 'narrate')).toMatchObject({ calls: 5, failures: 1 })
  })
})
