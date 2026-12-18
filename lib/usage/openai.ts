import 'server-only'
import OpenAI from 'openai'
import { createOpenAI } from '@ai-sdk/openai'
import { openaiCost } from './pricing'
import { parseOpenAIBody, parseOpenAIRequest, parseOpenAISSE, type ParsedUsage } from './parse'
import { recordUsage, type UsageEvent } from './record'

/**
 * A `fetch` for OpenAI that logs token usage + estimated cost per call to
 * `api_cost_events`. Works with the `openai` SDK, `@ai-sdk/openai`, and raw
 * fetch calls, including streamed responses (read from a tee'd copy).
 */
export function trackedOpenAIFetch(feature: string): typeof fetch {
  return async (input, init) => {
    const method = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase()
    if (method !== 'POST') return fetch(input, init)

    const request = parseOpenAIRequest(init?.body)
    const toEvent = (parsed: ParsedUsage | null, ok = true): UsageEvent => {
      const model = parsed?.model ?? request.model
      const usage = parsed?.usage
      return {
        provider: 'openai',
        feature,
        model,
        inputTokens: usage?.inputTokens,
        outputTokens: usage?.outputTokens,
        units: usage?.images,
        unitType: usage?.images ? 'images' : undefined,
        costUsd: model && usage ? openaiCost(model, usage) : 0,
        ok,
      }
    }

    let res: Response
    try {
      res = await fetch(input, init)
    } catch (err) {
      recordUsage(toEvent(null, false))
      throw err
    }

    if (!res.ok) {
      recordUsage(toEvent(null, false))
      return res
    }

    const contentType = res.headers.get('content-type') ?? ''
    if (contentType.includes('text/event-stream') && res.body) {
      const [forCaller, forUsage] = res.body.tee()
      recordUsage(new Response(forUsage).text().then((text) => toEvent(parseOpenAISSE(text))))
      return new Response(forCaller, { status: res.status, statusText: res.statusText, headers: res.headers })
    }
    if (contentType.includes('application/json')) {
      recordUsage(
        res
          .clone()
          .json()
          .then((body) => toEvent(parseOpenAIBody(body)))
          .catch(() => toEvent(null)),
      )
      return res
    }
    recordUsage(toEvent(null))
    return res
  }
}

/** `openai` SDK client whose calls are attributed to `feature` on the Usage dashboard. */
export function openaiClient(feature: string): OpenAI {
  return new OpenAI({ apiKey: process.env.OPENAI_API_KEY, fetch: trackedOpenAIFetch(feature) })
}

/** AI SDK model whose calls are attributed to `feature` on the Usage dashboard. */
export function openaiModel(feature: string, modelId: string) {
  return createOpenAI({ fetch: trackedOpenAIFetch(feature) })(modelId)
}
