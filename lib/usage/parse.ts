import type { OpenAIUsage } from './pricing'

/**
 * Pure helpers that pull token usage out of OpenAI HTTP traffic. Kept free of
 * server imports so they can be unit-tested.
 */

export interface ParsedUsage {
  model: string | null
  usage: OpenAIUsage | null
}

type Obj = Record<string, unknown>

const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v)
const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0)

/** Model + stream flag from a JSON request body (string bodies only). */
export function parseOpenAIRequest(body: unknown): { model: string | null; stream: boolean } {
  if (typeof body !== 'string') return { model: null, stream: false }
  try {
    const json = JSON.parse(body) as unknown
    if (!isObj(json)) return { model: null, stream: false }
    return { model: typeof json.model === 'string' ? json.model : null, stream: json.stream === true }
  } catch {
    return { model: null, stream: false }
  }
}

/**
 * Usage from one JSON payload: a full response (chat, responses, embeddings,
 * images) or a single streaming event (chat chunk, `response.completed`).
 */
export function parseOpenAIBody(body: unknown): ParsedUsage {
  if (!isObj(body)) return { model: null, usage: null }
  // Responses API stream events wrap the response object.
  if (isObj(body.response)) return parseOpenAIBody(body.response)

  const model = typeof body.model === 'string' ? body.model : null
  const images = Array.isArray(body.data) && body.data.some((d) => isObj(d) && ('b64_json' in d || 'url' in d))
    ? body.data.length
    : undefined
  const u = body.usage
  if (!isObj(u)) return { model, usage: images ? { inputTokens: 0, outputTokens: 0, images } : null }

  const details = isObj(u.input_tokens_details) ? u.input_tokens_details : null
  return {
    model,
    usage: {
      inputTokens: num(u.prompt_tokens) || num(u.input_tokens),
      outputTokens: num(u.completion_tokens) || num(u.output_tokens),
      imageInputTokens: details ? num(details.image_tokens) : undefined,
      images,
    },
  }
}

/** Usage from a full Server-Sent Events transcript; the last usage block wins. */
export function parseOpenAISSE(text: string): ParsedUsage {
  let model: string | null = null
  let usage: OpenAIUsage | null = null
  for (const line of text.split('\n')) {
    if (!line.startsWith('data:')) continue
    const data = line.slice(5).trim()
    if (!data || data === '[DONE]') continue
    try {
      const parsed = parseOpenAIBody(JSON.parse(data))
      model = parsed.model ?? model
      usage = parsed.usage ?? usage
    } catch {
      /* partial or non-JSON line */
    }
  }
  return { model, usage }
}
