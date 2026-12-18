import 'server-only'
import { after } from 'next/server'
import { createAdminClient } from '@/lib/supabase/server'
import type { UsageProvider } from './pricing'

export interface UsageEvent {
  provider: UsageProvider
  /** Product feature that made the call, e.g. 'narrate' or 'portrait'. */
  feature: string
  model?: string | null
  inputTokens?: number
  outputTokens?: number
  /** Non-token usage amount, described by `unitType`. */
  units?: number
  unitType?: 'images' | 'characters' | 'credits' | 'emails'
  costUsd?: number
  ok?: boolean
}

let warned = false

async function insert(event: UsageEvent): Promise<void> {
  const client = createAdminClient()
  if (!client) return
  const { error } = await client.from('api_cost_events').insert({
    provider: event.provider,
    feature: event.feature.slice(0, 64),
    model: event.model ?? null,
    input_tokens: Math.round(event.inputTokens ?? 0),
    output_tokens: Math.round(event.outputTokens ?? 0),
    units: event.units ?? 0,
    unit_type: event.unitType ?? null,
    cost_usd: event.costUsd ?? 0,
    ok: event.ok ?? true,
  })
  if (error && !warned) {
    warned = true
    console.warn('[usage] could not record API usage (is migration 20261218_002 applied?):', error.message)
  }
}

/**
 * Log one billable API call to `api_cost_events` without delaying the
 * response. Accepts a promise so streamed usage can be recorded once the
 * stream finishes. Never throws.
 */
export function recordUsage(event: UsageEvent | Promise<UsageEvent | null>): void {
  const task = async () => {
    try {
      const resolved = await event
      if (resolved) await insert(resolved)
    } catch (err) {
      console.warn('[usage] record failed:', err instanceof Error ? err.message : err)
    }
  }
  try {
    after(task)
  } catch {
    // Outside a request scope (scripts, tests): run detached.
    void task()
  }
}
