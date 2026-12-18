import 'server-only'
import { createAdminClient } from '@/lib/supabase/server'
import { getMeshyBalance } from '@/lib/meshy'
import { getElevenLabsSubscription } from '@/lib/elevenlabs'
import { dayRange, summarizeUsage, type CostSummaryRow, type UsageSummary } from './summary'

export interface TopUser {
  userId: string
  username: string | null
  requests: number
  lastRequest: string
}

export interface UsageReport {
  summary: UsageSummary
  topUsers: TopUser[]
  /** Set when the ledger could not be read (e.g. migration not applied). */
  error: string | null
}

export async function getUsageReport(days: number): Promise<UsageReport> {
  const empty = summarizeUsage([], days)
  const client = createAdminClient()
  if (!client) return { summary: empty, topUsers: [], error: 'Supabase service role is not configured.' }

  const since = `${dayRange(days)[0]}T00:00:00Z`
  const [costs, users] = await Promise.all([
    client.rpc('admin_api_cost_summary', { p_since: since }),
    client.rpc('admin_api_usage_by_user', { p_since: since, p_limit: 8 }),
  ])

  if (costs.error) {
    console.error('[usage] admin_api_cost_summary failed:', costs.error.message)
    return {
      summary: empty,
      topUsers: [],
      error: 'Usage ledger unavailable. Apply migration 20261218_002_api_cost_events.sql.',
    }
  }

  return {
    summary: summarizeUsage((costs.data ?? []) as CostSummaryRow[], days),
    topUsers: (users.data ?? []).map((u) => ({
      userId: u.user_id,
      username: u.username,
      requests: Number(u.requests) || 0,
      lastRequest: u.last_request,
    })),
    error: null,
  }
}

// ─── Connections ────────────────────────────────────────

export type ConnectionStatus = 'connected' | 'missing' | 'error'

export interface Connection {
  id: string
  name: string
  purpose: string
  status: ConnectionStatus
  /** Live account balance/quota when the vendor exposes one. */
  balance?: { label: string; value: string; percentUsed?: number }
  note?: string
  dashboardUrl?: string
}

const fmt = new Intl.NumberFormat('en-US')

/** The key works, but can't read its balance (e.g. a scoped key). */
class BalanceUnavailable extends Error {}

async function withTimeout<T>(promise: Promise<T>, ms = 5000): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('timed out')), ms)
      }),
    ])
  } finally {
    clearTimeout(timer)
  }
}

async function check(
  base: Omit<Connection, 'status'>,
  configured: boolean,
  balance?: () => Promise<Connection['balance']>,
): Promise<Connection> {
  if (!configured) return { ...base, status: 'missing', note: 'API key not set' }
  if (!balance) return { ...base, status: 'connected' }
  try {
    return { ...base, status: 'connected', balance: await withTimeout(balance()) }
  } catch (err) {
    if (err instanceof BalanceUnavailable) return { ...base, status: 'connected', note: err.message }
    const message = err instanceof Error ? err.message : String(err)
    return { ...base, status: 'error', note: message.slice(0, 120) }
  }
}

export async function getConnections(): Promise<Connection[]> {
  const env = process.env
  return Promise.all([
    check(
      { id: 'openai', name: 'OpenAI', purpose: 'Text, embeddings & images', dashboardUrl: 'https://platform.openai.com/usage' },
      Boolean(env.OPENAI_API_KEY),
    ),
    check(
      { id: 'gemini', name: 'Google Gemini', purpose: 'Image fallback', dashboardUrl: 'https://aistudio.google.com/usage' },
      Boolean(env.GEMINI_API_KEY || env.GOOGLE_GENERATIVE_AI_API_KEY || env.GOOGLE_API_KEY),
    ),
    check(
      { id: 'stability', name: 'Stability AI', purpose: 'Image fallback', dashboardUrl: 'https://platform.stability.ai/account/credits' },
      Boolean(env.STABILITY_API_KEY),
      async () => {
        const res = await fetch('https://api.stability.ai/v1/user/balance', {
          headers: { Authorization: `Bearer ${env.STABILITY_API_KEY}` },
          cache: 'no-store',
        })
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        const { credits } = (await res.json()) as { credits: number }
        return { label: 'Credits left', value: fmt.format(Math.round(credits * 10) / 10) }
      },
    ),
    check(
      { id: 'meshy', name: 'Meshy', purpose: '3D models', dashboardUrl: 'https://www.meshy.ai/settings/api' },
      Boolean(env.MESHY_API_KEY),
      async () => ({ label: 'Credits left', value: fmt.format(await getMeshyBalance()) }),
    ),
    check(
      { id: 'elevenlabs', name: 'ElevenLabs', purpose: 'Voice & sound effects', dashboardUrl: 'https://elevenlabs.io/app/subscription' },
      Boolean(env.ELEVENLABS_API_KEY),
      async () => {
        const sub = await getElevenLabsSubscription().catch((err: unknown) => {
          if (/missing the permission/i.test(String((err as Error)?.message ?? err))) {
            throw new BalanceUnavailable('Add user_read permission to show quota')
          }
          throw err
        })
        const percentUsed = sub.characterLimit ? Math.round((sub.characterCount / sub.characterLimit) * 100) : undefined
        return {
          label: 'Credits used this period',
          value: `${fmt.format(sub.characterCount)} / ${fmt.format(sub.characterLimit)}`,
          percentUsed,
        }
      },
    ),
    check(
      { id: 'resend', name: 'Resend', purpose: 'Transactional email', dashboardUrl: 'https://resend.com/emails' },
      Boolean(env.RESEND_API_KEY),
    ),
    check(
      { id: 'freesound', name: 'Freesound', purpose: 'Sound search (free)' },
      Boolean(env.FREESOUND_API_KEY),
    ),
    check({ id: 'srd', name: 'Open5E + D&D 5e SRD', purpose: 'Rules data (free, no key)' }, true),
  ])
}
