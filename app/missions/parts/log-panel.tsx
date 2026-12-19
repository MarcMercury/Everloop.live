'use client'

import dynamic from 'next/dynamic'
import { useEffect, useRef, useState } from 'react'
import { BookOpen, Check, Gem, Lock, Map as MapIcon, Orbit, ScrollText, Sparkles } from 'lucide-react'
import type { ArcView, MissionView } from '@/lib/missions/view'
import { HintVisual } from './hint-visual'

const ModelViewer = dynamic(() => import('@/components/3d/model-viewer').then((m) => m.ModelViewer), { ssr: false })

type Tab = 'missions' | 'shards' | 'journal' | 'echoes'

function ShardModel({ arc }: { arc: string }) {
  const [state, setState] = useState<{ url?: string; progress?: number; error?: string } | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  async function poll() {
    const res = await fetch('/api/missions/shard-model', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ arc }) })
    const body = (await res.json().catch(() => ({}))) as { url?: string; progress?: number; error?: string; pending?: boolean }
    setState(body)
    if (body.pending) timer.current = setTimeout(poll, 8000)
  }
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current)
  }, [])

  if (!state)
    return (
      <button type="button" onClick={() => void poll()} className="inline-flex items-center gap-1.5 rounded-md border border-gold/30 px-3 py-1.5 text-sm text-gold hover:bg-gold/10">
        <Orbit className="h-4 w-4" /> Hold it in the light (3D)
      </button>
    )
  if (state.url) return <ModelViewer modelUrl={state.url} className="h-64 w-full rounded-lg" autoRotate />
  if (state.error) return <p className="text-xs text-red-300">{state.error}</p>
  return <p className="text-xs text-parchment-muted">The Shard is taking shape… {state.progress ?? 0}%</p>
}

function ShardCard({ arc, art, onResonate }: { arc: ArcView; art: Record<string, string>; onResonate: (arc: ArcView) => void }) {
  const badge = {
    claimed: 'border-gold/60 text-gold',
    active: 'border-emerald-400/50 text-emerald-200',
    locked: 'border-parchment-muted/30 text-parchment-muted',
    sealed: 'border-parchment-muted/20 text-parchment-muted/70',
  }[arc.status]
  return (
    <article className={`space-y-2 rounded-lg border bg-teal-deep/50 p-3 ${arc.status === 'claimed' ? 'border-gold/40' : 'border-gold/10'}`}>
      <header className="flex items-start justify-between gap-2">
        <div>
          <p className="text-[11px] uppercase tracking-[0.18em] text-parchment-muted">Shard {arc.index}</p>
          <h4 className="font-serif text-lg text-parchment">{arc.title}</h4>
        </div>
        <span className={`rounded-full border px-2 py-0.5 text-[10px] uppercase tracking-wider ${badge}`}>
          {arc.status === 'sealed' ? 'not yet formed' : arc.status}
        </span>
      </header>
      <p className="font-serif text-sm italic text-parchment-dark">{arc.hook}</p>
      {arc.status === 'active' && (
        <div className="h-1.5 overflow-hidden rounded-full bg-black/40">
          <div className="h-full bg-emerald-400/70" style={{ width: `${(arc.done / Math.max(1, arc.total)) * 100}%` }} />
        </div>
      )}
      {arc.needs.length > 0 && (
        <ul className="space-y-0.5 text-xs text-parchment-muted">
          {arc.needs.map((n) => (
            <li key={n}>
              <Lock className="mr-1 inline h-3 w-3" />
              {n}
            </li>
          ))}
        </ul>
      )}
      {arc.status === 'claimed' && (
        <div className="space-y-3 pt-1">
          <div className="flex gap-3">
            {art[arc.artKey] && (
              // eslint-disable-next-line @next/next/no-img-element -- generated art from Storage
              <img src={art[arc.artKey]} alt={arc.shardName} className="h-20 w-20 rounded-lg border border-gold/40 object-cover" />
            )}
            <div>
              <p className="font-serif text-gold">{arc.shardName}</p>
              <p className="text-xs text-parchment-muted">{arc.shard}</p>
            </div>
          </div>
          <ShardModel arc={arc.id} />
          <button type="button" onClick={() => onResonate(arc)} className="btn-fantasy w-full text-sm">
            <Sparkles className="mr-1.5 inline h-4 w-4" />
            Resonate · layer {arc.resonanceLayer + 1}
          </button>
        </div>
      )}
    </article>
  )
}

export function LogPanel({
  view,
  art,
  onTravel,
  onResonate,
}: {
  view: MissionView
  art: Record<string, string>
  onTravel: (place: string) => void
  onResonate: (arc: ArcView) => void
}) {
  const [tab, setTab] = useState<Tab>('missions')
  const r = view.region
  const discovered = new Set(r.places.filter((p) => p.discovered).map((p) => p.name))
  const open = r.missions.filter((m) => m.status === 'available' || m.status === 'waiting')
  const rumors = r.missions.filter((m) => m.status === 'rumor')
  const done = r.missions.filter((m) => m.status === 'done')
  const tabs: Array<{ id: Tab; label: string; icon: typeof ScrollText; count?: number }> = [
    { id: 'missions', label: 'Missions', icon: ScrollText, count: open.length },
    { id: 'shards', label: 'Shards', icon: Gem },
    { id: 'journal', label: 'Journal', icon: BookOpen, count: view.journal.length },
    { id: 'echoes', label: 'Echoes', icon: Sparkles, count: view.echoes.length },
  ]

  return (
    <section className="rounded-xl border border-gold/20 bg-teal-rich/60">
      <nav className="flex border-b border-gold/15" role="tablist">
        {tabs.map(({ id, label, icon: Icon, count }) => (
          <button
            key={id}
            role="tab"
            aria-selected={tab === id}
            type="button"
            onClick={() => setTab(id)}
            className={`flex flex-1 items-center justify-center gap-1.5 px-2 py-3 text-xs sm:text-sm ${tab === id ? 'border-b-2 border-gold text-gold' : 'text-parchment-muted hover:text-parchment'}`}
          >
            <Icon className="h-4 w-4" />
            <span className="hidden sm:inline">{label}</span>
            {count ? <span className="rounded-full bg-gold/15 px-1.5 text-[10px]">{count}</span> : null}
          </button>
        ))}
      </nav>
      <div className="max-h-[70vh] space-y-3 overflow-y-auto p-4">
        {tab === 'missions' && (
          <>
            {open.length === 0 && <p className="text-sm italic text-parchment-muted">No open trails. Rest, wait, or explore.</p>}
            {open.map((m) => (
              <div key={m.id} className="rounded-lg border border-gold/15 bg-teal-deep/50 p-3">
                <p className="font-serif text-parchment">
                  {m.title}
                  {m.optional && <span className="ml-2 text-[10px] uppercase tracking-wider text-parchment-muted">optional</span>}
                </p>
                <p className="text-sm text-parchment-muted">{m.brief}</p>
                <div className="mt-2 flex items-center justify-between text-xs">
                  <span className="text-parchment-muted">
                    <MapIcon className="mr-1 inline h-3 w-3" />
                    {m.at}
                    {m.status === 'waiting' && ` · only at ${m.phases?.join(' or ')}`}
                  </span>
                  {m.at !== r.location.name && discovered.has(m.at) && (
                    <button type="button" onClick={() => onTravel(m.at)} className="text-gold hover:underline">
                      Go there
                    </button>
                  )}
                  {!discovered.has(m.at) && <span className="italic text-parchment-muted">not yet on your map</span>}
                </div>
              </div>
            ))}
            {rumors.length > 0 && <h4 className="pt-2 text-[11px] uppercase tracking-[0.18em] text-parchment-muted">Rumors</h4>}
            {rumors.map((m) => (
              <p key={m.id} className="border-l-2 border-gold/20 pl-3 font-serif text-sm italic text-parchment-dark">
                {m.brief}
              </p>
            ))}
            {done.length > 0 && (
              <details className="pt-2">
                <summary className="cursor-pointer text-[11px] uppercase tracking-[0.18em] text-parchment-muted">Completed ({done.length})</summary>
                <ul className="mt-2 space-y-1">
                  {done.map((m) => (
                    <li key={m.id} className="text-sm text-parchment-muted">
                      <Check className="mr-1 inline h-3.5 w-3.5 text-emerald-400" />
                      {m.title}
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </>
        )}
        {tab === 'shards' && r.arcs.map((arc) => <ShardCard key={arc.id} arc={arc} art={art} onResonate={onResonate} />)}
        {tab === 'journal' && (
          <>
            {view.journal.length === 0 && <p className="text-sm italic text-parchment-muted">Your journal is empty. Talk to people. Look closely.</p>}
            {[...view.journal].reverse().map((j) => (
              <article key={j.id} className="space-y-2 rounded-lg border border-gold/15 bg-[#1b2a26] p-3">
                <header className="flex items-center justify-between gap-2">
                  <h4 className="font-serif text-parchment">{j.title}</h4>
                  <span className={`text-[10px] uppercase tracking-wider ${j.region === r.id ? 'text-parchment-muted' : 'text-gold'}`}>{j.regionName}</span>
                </header>
                {j.artKey && art[j.artKey] && (
                  // eslint-disable-next-line @next/next/no-img-element -- generated art from Storage
                  <img src={art[j.artKey]} alt="" className="max-h-40 w-full rounded object-cover" />
                )}
                <p className="whitespace-pre-line font-serif text-sm text-parchment-dark">{j.text}</p>
                {j.hint && <HintVisual hint={j.hint} />}
              </article>
            ))}
          </>
        )}
        {tab === 'echoes' && (
          <>
            {view.echoes.length === 0 && <p className="text-sm italic text-parchment-muted">Claim a Shard, then resonate with it. It remembers more than it should.</p>}
            {view.echoes.map((e, i) => (
              <p key={i} className="border-l-2 border-gold/30 pl-3 font-serif text-sm italic text-parchment-dark">
                {e}
              </p>
            ))}
          </>
        )}
      </div>
    </section>
  )
}
