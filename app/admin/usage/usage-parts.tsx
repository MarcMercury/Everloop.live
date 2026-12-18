import type { ReactNode } from 'react'
import { ExternalLink } from 'lucide-react'
import type { Connection } from '@/lib/usage/report'

// ─── Labels & formatting ────────────────────────────────

export const PROVIDERS: Record<string, { label: string; color: string }> = {
  openai: { label: 'OpenAI', color: 'bg-emerald-400' },
  gemini: { label: 'Google Gemini', color: 'bg-sky-400' },
  stability: { label: 'Stability AI', color: 'bg-violet-400' },
  meshy: { label: 'Meshy', color: 'bg-amber-400' },
  elevenlabs: { label: 'ElevenLabs', color: 'bg-pink-400' },
  resend: { label: 'Resend', color: 'bg-slate-400' },
}

const FEATURES: Record<string, string> = {
  narrate: 'Quest narration',
  'ai-narration': 'AI DM narration',
  'world-clock': 'World clock',
  'session-summary': 'Session summaries',
  backstory: 'Character backstories',
  recap: 'Session recaps',
  celestial: 'Celestial guidance',
  'spell-recommend': 'Spell recommendations',
  'canon-analysis': 'Canon analysis',
  refine: 'Note refinement',
  weave: 'Story weaving',
  'voice-analysis': 'Voice analysis',
  'tone-indicator': 'Tone indicator',
  'lore-chat': 'Lore chat',
  'lore-search': 'Lore search',
  'lore-agent-discovery': 'Lore agent discovery',
  'entity-description': 'Entity descriptions',
  'entity-embedding': 'Entity embeddings',
  'entity-image': 'Entity images',
  portrait: 'Character portraits',
  'story-cover': 'Story covers',
  'quest-map': 'Quest maps',
  'scene-image': 'Scene images',
  'map-sublayer-texture': 'World map textures',
  'map-depth': 'World map depth',
  image: 'Images (other)',
  'text-to-3d-preview': '3D model — mesh',
  'text-to-3d-refine': '3D model — texture',
  'image-to-3d': 'Image → 3D',
  'multi-image-to-3d': 'Multi-image → 3D',
  retexture: '3D retexture',
  'text-to-speech': 'Text to speech',
  'sound-effects': 'Sound effects',
  email: 'Emails',
}

export const providerLabel = (id: string) => PROVIDERS[id]?.label ?? id
export const featureLabel = (id: string) => FEATURES[id] ?? id.replace(/[-_]/g, ' ').replace(/^\w/, (c) => c.toUpperCase())

const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 })
const whole = new Intl.NumberFormat('en-US')

export function formatUsd(value: number): string {
  if (value === 0) return '$0.00'
  if (value < 0.01) return '<$0.01'
  if (value >= 1000) return `$${compact.format(value)}`
  return `$${value.toFixed(2)}`
}

export const formatCount = (value: number) => (value >= 10_000 ? compact.format(value) : whole.format(Math.round(value)))

/** "12.3K tokens · 4 images" */
export function formatUsage(tokens: number, units: Record<string, number>): string {
  const parts: string[] = []
  if (tokens) parts.push(`${formatCount(tokens)} tokens`)
  for (const [type, amount] of Object.entries(units)) parts.push(`${formatCount(amount)} ${amount === 1 ? type.replace(/s$/, '') : type}`)
  return parts.join(' · ') || '—'
}

export function formatDay(day: string, opts: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' }): string {
  return new Date(`${day}T00:00:00Z`).toLocaleDateString('en-US', { ...opts, timeZone: 'UTC' })
}

// ─── Building blocks ────────────────────────────────────

export function Panel({ title, subtitle, children, className = '' }: { title: string; subtitle?: string; children: ReactNode; className?: string }) {
  return (
    <section className={`glass rounded-lg border border-gold/10 overflow-hidden ${className}`}>
      <header className="px-5 py-3 border-b border-gold/10">
        <h2 className="font-medium text-parchment">{title}</h2>
        {subtitle && <p className="text-xs text-parchment-muted mt-0.5">{subtitle}</p>}
      </header>
      {children}
    </section>
  )
}

export function StatCard({ label, value, hint, tone = 'text-parchment' }: { label: string; value: string; hint?: string; tone?: string }) {
  return (
    <div className="glass rounded-lg p-4 border border-gold/10">
      <p className="text-xs text-parchment-muted">{label}</p>
      <p className={`text-2xl font-semibold mt-1 ${tone}`}>{value}</p>
      {hint && <p className="text-xs text-parchment-muted mt-1">{hint}</p>}
    </div>
  )
}

export function EmptyRow({ colSpan, children }: { colSpan: number; children: ReactNode }) {
  return (
    <tr>
      <td colSpan={colSpan} className="p-8 text-center text-sm text-parchment-muted">
        {children}
      </td>
    </tr>
  )
}

export const th = 'p-3 text-xs text-parchment-muted font-medium uppercase tracking-wider'
export const td = 'p-3'

/** Daily spend as simple bars; falls back to request counts when nothing was billed. */
export function DailyChart({ daily }: { daily: Array<{ day: string; cost: number; calls: number }> }) {
  const useCost = daily.some((d) => d.cost > 0)
  const values = daily.map((d) => (useCost ? d.cost : d.calls))
  const max = Math.max(...values, 0)
  const labelEvery = Math.ceil(daily.length / 7)

  return (
    <div className="p-5">
      {max === 0 ? (
        <p className="h-36 flex items-center justify-center text-sm text-parchment-muted">No usage recorded in this period.</p>
      ) : (
        <div className="h-36 flex items-end gap-[2px]">
          {daily.map((d, i) => (
            <div
              key={d.day}
              className="flex-1 h-full flex items-end group"
              title={`${formatDay(d.day)} · ${formatUsd(d.cost)} · ${whole.format(d.calls)} requests`}
            >
              <div
                className="w-full rounded-t-sm bg-gold/60 group-hover:bg-gold transition-colors"
                style={{ height: `${values[i] > 0 ? Math.max(2, (values[i] / max) * 100) : 0}%` }}
              />
            </div>
          ))}
        </div>
      )}
      <div className="flex mt-2 text-[10px] text-parchment-muted">
        {daily.map((d, i) => (
          <span key={d.day} className="flex-1 relative h-3">
            {i % labelEvery === 0 && (
              <span className="absolute left-1/2 -translate-x-1/2 whitespace-nowrap">{formatDay(d.day)}</span>
            )}
          </span>
        ))}
      </div>
      {!useCost && max > 0 && <p className="text-xs text-parchment-muted mt-2">Showing requests (no billable cost recorded).</p>}
    </div>
  )
}

const STATUS_STYLES: Record<Connection['status'], { dot: string; text: string; label: string }> = {
  connected: { dot: 'bg-emerald-400', text: 'text-emerald-300', label: 'Connected' },
  missing: { dot: 'bg-parchment-muted/40', text: 'text-parchment-muted', label: 'Not configured' },
  error: { dot: 'bg-red-400', text: 'text-red-300', label: 'Error' },
}

export function ConnectionRow({ c }: { c: Connection }) {
  const s = STATUS_STYLES[c.status]
  return (
    <li className="px-5 py-3 flex items-start gap-3">
      <span className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${s.dot}`} />
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <span className="text-sm text-parchment font-medium">{c.name}</span>
          {c.dashboardUrl && (
            <a href={c.dashboardUrl} target="_blank" rel="noreferrer" className="text-parchment-muted hover:text-gold" aria-label={`${c.name} billing dashboard`}>
              <ExternalLink className="w-3 h-3" />
            </a>
          )}
        </div>
        <p className="text-xs text-parchment-muted">{c.purpose}</p>
        {c.balance?.percentUsed !== undefined && (
          <div className="mt-1.5 h-1 rounded-full bg-gold/10 overflow-hidden">
            <div
              className={`h-full ${c.balance.percentUsed >= 85 ? 'bg-red-400' : 'bg-gold/70'}`}
              style={{ width: `${Math.min(100, c.balance.percentUsed)}%` }}
            />
          </div>
        )}
      </div>
      <div className="text-right shrink-0">
        {c.balance ? (
          <>
            <p className="text-sm text-parchment tabular-nums">{c.balance.value}</p>
            <p className="text-[10px] text-parchment-muted">{c.balance.label}</p>
          </>
        ) : (
          <p className={`text-xs ${s.text}`} title={c.note}>
            {s.label}
          </p>
        )}
        {c.note && c.status !== 'missing' && (
          <p className={`text-[10px] max-w-48 truncate ${c.status === 'error' ? 'text-red-300/80' : 'text-parchment-muted'}`} title={c.note}>
            {c.note}
          </p>
        )}
      </div>
    </li>
  )
}
