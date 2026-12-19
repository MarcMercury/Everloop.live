'use client'

import { Eye, Heart, MessageSquare, Shield, Sparkles, Swords, Undo2, Zap } from 'lucide-react'
import type { MissionView } from '@/lib/missions/view'

type RegionView = MissionView['region']

function Bar({ value, max, color }: { value: number; max: number; color: string }) {
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-black/40">
      <div className="h-full rounded-full transition-all duration-500" style={{ width: `${Math.max(0, (value / max) * 100)}%`, background: color }} />
    </div>
  )
}

export function CombatPanel({
  region,
  art,
  busy,
  onFight,
}: {
  region: RegionView
  art: Record<string, string>
  busy: boolean
  onFight: (move: string) => void
}) {
  const e = region.encounter!
  const t = region.traveler
  const crushing = /crushing/.test(e.intent)
  const btn = 'inline-flex items-center justify-center gap-1.5 rounded-md border px-3 py-2.5 text-sm transition disabled:opacity-40'
  return (
    <section className="overflow-hidden rounded-xl border border-red-500/30 bg-gradient-to-b from-red-950/40 to-teal-deep" aria-live="polite">
      <div className="grid gap-4 p-4 sm:grid-cols-[180px_1fr] sm:p-5">
        {art[e.artKey] ? (
          // eslint-disable-next-line @next/next/no-img-element -- generated art from Storage
          <img src={art[e.artKey]} alt={e.name} className="aspect-square w-full rounded-lg border border-red-500/30 object-cover" />
        ) : (
          <div className="flex aspect-square w-full items-center justify-center rounded-lg border border-red-500/30 bg-red-950/40">
            <Swords className="h-10 w-10 text-red-400/60" />
          </div>
        )}
        <div className="space-y-3">
          <div>
            <h2 className="font-serif text-2xl text-parchment">{e.name}</h2>
            <div className="mt-1 flex items-center gap-2 text-xs text-parchment-muted">
              <span>
                {e.hp}/{e.maxHp}
              </span>
              <Bar value={e.hp} max={e.maxHp} color="#b4413a" />
              <span>AC {e.ac}</span>
            </div>
          </div>
          <div className={`rounded-md border p-3 ${crushing ? 'border-red-400/60 bg-red-900/30' : 'border-gold/20 bg-black/20'}`}>
            <p className="text-[11px] uppercase tracking-[0.18em] text-parchment-muted">Next, it will</p>
            <p className={`font-serif text-lg ${crushing ? 'text-red-300' : 'text-parchment'}`}>{e.intent}</p>
            {crushing && <p className="text-xs text-red-200/80">A heavy blow is coming. Guarding halves it; a ward stops it.</p>}
          </div>
          <div className="flex items-center gap-2 text-xs text-parchment-muted">
            <Heart className="h-3.5 w-3.5 text-red-400" />
            <span className="w-14">
              {t.hp}/{t.maxHp}
            </span>
            <Bar value={t.hp} max={t.maxHp} color="#5fae7a" />
            <span>AC {t.ac}</span>
          </div>
          <div className="flex flex-wrap gap-1.5 text-[11px]">
            {e.guard && <span className="rounded bg-sky-900/50 px-2 py-0.5 text-sky-200">Guarding</span>}
            {e.advantage && <span className="rounded bg-gold/20 px-2 py-0.5 text-gold">Opening seen</span>}
            {e.warded && <span className="rounded bg-violet-900/50 px-2 py-0.5 text-violet-200">Warded</span>}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 border-t border-red-500/20 p-4 sm:grid-cols-4">
        <button type="button" disabled={busy} onClick={() => onFight('attack')} className={`${btn} border-gold/40 bg-gold/10 text-parchment hover:bg-gold/20`}>
          <Swords className="h-4 w-4 text-gold" /> Attack
        </button>
        <button type="button" disabled={busy} onClick={() => onFight('guard')} className={`${btn} border-sky-400/30 text-parchment hover:bg-sky-900/30`}>
          <Shield className="h-4 w-4 text-sky-300" /> Guard
        </button>
        <button type="button" disabled={busy || !e.abilityReady} onClick={() => onFight('ability')} className={`${btn} border-violet-400/30 text-parchment hover:bg-violet-900/30`}>
          <Zap className="h-4 w-4 text-violet-300" /> {t.abilityName}
          {!e.abilityReady && <span className="text-xs text-parchment-muted">({e.abilityCooldown})</span>}
        </button>
        <button type="button" disabled={busy} onClick={() => onFight('flee')} className={`${btn} border-parchment-muted/30 text-parchment-muted hover:text-parchment`}>
          <Undo2 className="h-4 w-4" /> Fall back
        </button>
        {e.canExploit && (
          <button type="button" disabled={busy} onClick={() => onFight('exploit')} className={`${btn} col-span-2 border-gold bg-gold/20 text-gold hover:bg-gold/30`}>
            <Eye className="h-4 w-4" /> {e.canExploit}
          </button>
        )}
        {e.canParley && (
          <button type="button" disabled={busy} onClick={() => onFight('parley')} className={`${btn} col-span-2 border-emerald-400/40 text-emerald-200 hover:bg-emerald-900/30`}>
            <MessageSquare className="h-4 w-4" /> {e.canParley}
          </button>
        )}
        {region.items
          .filter((i) => i.use)
          .map((i) => (
            <button key={i.id} type="button" disabled={busy} onClick={() => onFight(`item:${i.id}`)} className={`${btn} border-gold/20 text-parchment-dark hover:bg-gold/10`} title={i.description}>
              <Sparkles className="h-4 w-4 text-gold/70" /> {i.name} ×{i.count}
            </button>
          ))}
      </div>

      <ol className="max-h-40 space-y-1 overflow-y-auto border-t border-red-500/20 p-4 text-sm text-parchment-dark">
        {e.log.map((line, i) => (
          <li key={i} className={i === 0 ? 'text-parchment' : ''}>
            {line}
          </li>
        ))}
      </ol>
    </section>
  )
}
