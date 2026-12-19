'use client'

import { Gem, Lock, UserRound } from 'lucide-react'
import type { DeckOption } from '@/lib/actions/missions'
import type { MissionView } from '@/lib/missions/view'

export function PartyBar({
  view,
  art,
  deck,
  busy,
  onAct,
}: {
  view: MissionView
  art: Record<string, string>
  deck: DeckOption[]
  busy: boolean
  onAct: (action: Record<string, unknown>) => void
}) {
  const canSwitch = view.region.location.canSwitch
  const traveler = view.region.traveler
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] uppercase tracking-[0.2em] text-gold/80">The Eight Fares</p>
          <p className="text-sm text-parchment-muted">
            <Gem className="mr-1 inline h-4 w-4 text-gold" />
            {view.shardsClaimed} of {view.shardsTotal} Shards claimed
          </p>
        </div>
        {view.region.location.canRest && (
          <label className="flex items-center gap-2 text-sm text-parchment-muted">
            <UserRound className="h-4 w-4 text-gold" />
            Who walks this road?
            <select
              disabled={busy}
              value={traveler.deckId ?? ''}
              onChange={(e) => onAct({ t: 'assign', region: view.active, characterId: e.target.value || null })}
              className="rounded-md border border-gold/30 bg-teal-deep px-2 py-1 text-parchment"
            >
              <option value="">{view.party.find((p) => p.active)?.isDeck ? 'The region’s own traveler' : traveler.name}</option>
              {deck.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} · {d.race} {d.className} {d.level}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      <div className="flex gap-2 overflow-x-auto pb-1">
        {view.party.map((p) => {
          const portrait = p.active && traveler.portrait ? traveler.portrait : art[p.artKey]
          const disabled = busy || p.active || !canSwitch
          return (
            <button
              key={p.region}
              type="button"
              disabled={disabled}
              onClick={() => onAct({ t: 'switch', region: p.region })}
              title={p.active ? 'Your current traveler' : canSwitch ? `Take up ${p.name}’s trail` : 'You can change travelers in a town, village or inn.'}
              className={`group flex min-w-[150px] shrink-0 items-center gap-2 rounded-lg border p-2 text-left transition ${
                p.active ? 'border-gold bg-gold/10' : 'border-gold/15 bg-teal-deep/60 enabled:hover:border-gold/50'
              } disabled:cursor-default`}
            >
              {portrait ? (
                // eslint-disable-next-line @next/next/no-img-element -- generated portrait from Storage
                <img src={portrait} alt="" className={`h-10 w-10 rounded-full border border-gold/40 object-cover ${p.started ? '' : 'grayscale'}`} />
              ) : (
                <span className="flex h-10 w-10 items-center justify-center rounded-full border border-gold/30 bg-teal-mid text-gold">{p.name[0]}</span>
              )}
              <span className="min-w-0">
                <span className="block truncate font-serif text-sm text-parchment">{p.name}</span>
                <span className="block truncate text-[11px] text-parchment-muted">{p.regionName}</span>
                <span className="block text-[11px] text-gold/80">
                  {p.started ? `${p.claimed}/${p.total} · day ${p.day}` : (
                    <>
                      <Lock className="mr-0.5 inline h-3 w-3" />
                      waiting
                    </>
                  )}
                </span>
              </span>
            </button>
          )
        })}
      </div>
    </section>
  )
}
