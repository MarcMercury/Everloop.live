'use client'

import { useState } from 'react'
import { BedDouble, Hourglass, MessageCircle, Puzzle, Search, Sparkles, Swords, Volume2, Waves } from 'lucide-react'
import type { MissionCardView, MissionView } from '@/lib/missions/view'

type RegionView = MissionView['region']

function Art({ src, alt, className }: { src?: string; alt: string; className: string }) {
  if (!src) return <div className={`${className} animate-pulse bg-gradient-to-br from-teal-mid to-teal-deep`} aria-hidden="true" />
  // eslint-disable-next-line @next/next/no-img-element -- generated art from Storage
  return <img src={src} alt={alt} className={`${className} object-cover`} />
}

function Conversation({
  card,
  art,
  busy,
  onTalk,
  speak,
}: {
  card: MissionCardView
  art: Record<string, string>
  busy: boolean
  onTalk: (topic: string) => void
  speak: (key: string) => void
}) {
  const [question, setQuestion] = useState('')
  const [asking, setAsking] = useState(false)
  const [free, setFree] = useState<Array<{ q: string; a: string; key?: string }>>([])
  const npc = card.npc!

  async function ask() {
    const q = question.trim()
    if (!q) return
    setAsking(true)
    try {
      const res = await fetch('/api/missions/ask', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ npc: npc.id, question: q }) })
      const body = (await res.json()) as { text?: string; key?: string; error?: string }
      setFree((f) => [...f, { q, a: body.text ?? body.error ?? '…', key: body.key }])
      setQuestion('')
    } finally {
      setAsking(false)
    }
  }

  return (
    <div className="flex gap-4">
      <Art src={art[npc.artKey]} alt={npc.name} className="h-20 w-20 shrink-0 rounded-lg border border-gold/30" />
      <div className="min-w-0 flex-1 space-y-3">
        <div>
          <p className="font-serif text-lg text-parchment">{npc.name}</p>
          <p className="text-xs text-parchment-muted">{npc.role}</p>
        </div>
        {card.topics?.filter((t) => t.asked).map((t) => (
          <div key={t.id} className="space-y-1 text-sm">
            <p className="text-parchment-muted">“{t.ask}”</p>
            <p className="flex gap-2 text-parchment">
              <span className="font-serif italic">{t.answer}</span>
              <button type="button" aria-label="Hear this line" onClick={() => speak(`topic:${card.id}:${t.id}`)} className="shrink-0 text-gold/70 hover:text-gold">
                <Volume2 className="h-4 w-4" />
              </button>
            </p>
          </div>
        ))}
        {free.map((f, i) => (
          <div key={i} className="space-y-1 text-sm">
            <p className="text-parchment-muted">“{f.q}”</p>
            <p className="flex gap-2 font-serif italic text-parchment">
              {f.a}
              {f.key && (
                <button type="button" aria-label="Hear this line" onClick={() => speak(f.key!)} className="shrink-0 not-italic text-gold/70 hover:text-gold">
                  <Volume2 className="h-4 w-4" />
                </button>
              )}
            </p>
          </div>
        ))}
        <div className="flex flex-wrap gap-2">
          {card.topics?.filter((t) => !t.asked).map((t) => (
            <button
              key={t.id}
              type="button"
              disabled={busy || t.locked}
              onClick={() => onTalk(t.id)}
              title={t.locked ? 'You do not know enough to ask this yet.' : undefined}
              className="rounded-full border border-gold/30 px-3 py-1.5 text-left text-sm text-parchment hover:bg-gold/10 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <MessageCircle className="mr-1 inline h-3.5 w-3.5 text-gold" />
              {t.ask}
            </button>
          ))}
        </div>
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            void ask()
          }}
        >
          <input
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            maxLength={300}
            placeholder={`Say something to ${npc.name.split(' ')[0]}…`}
            className="min-w-0 flex-1 rounded-md border border-gold/20 bg-teal-deep/70 px-3 py-1.5 text-sm text-parchment placeholder:text-parchment-muted/60 focus:border-gold/50 focus:outline-none"
          />
          <button type="submit" disabled={asking || !question.trim()} className="rounded-md border border-gold/30 px-3 text-sm text-gold hover:bg-gold/10 disabled:opacity-40">
            {asking ? '…' : 'Ask'}
          </button>
        </form>
      </div>
    </div>
  )
}

const KIND_ICON = { talk: MessageCircle, search: Search, puzzle: Puzzle, fray: Waves, encounter: Swords, journey: Sparkles, claim: Sparkles } as const

export function ScenePanel({
  region,
  art,
  busy,
  onAct,
  onPuzzle,
  speak,
}: {
  region: RegionView
  art: Record<string, string>
  busy: boolean
  onAct: (action: Record<string, unknown>) => void
  onPuzzle: (card: MissionCardView) => void
  speak: (key: string) => void
}) {
  const loc = region.location
  return (
    <section className="overflow-hidden rounded-xl border border-gold/20 bg-teal-rich/60">
      <div className="relative h-44 sm:h-56">
        <Art src={art[loc.artKey]} alt={loc.name} className="absolute inset-0 h-full w-full" />
        <div className="absolute inset-0 bg-gradient-to-t from-teal-deep via-teal-deep/40 to-transparent" />
        <div className="absolute bottom-3 left-4 right-4">
          <p className="text-[11px] uppercase tracking-[0.2em] text-gold/80">{loc.category || region.name}</p>
          <h2 className="font-serif text-3xl text-parchment drop-shadow">{loc.name}</h2>
        </div>
      </div>
      <div className="space-y-5 p-4 sm:p-5">
        {loc.description && <p className="font-serif text-[15px] leading-relaxed text-parchment-dark">{loc.description}</p>}
        <div className="flex flex-wrap gap-2">
          {loc.canRest && (
            <button type="button" disabled={busy} onClick={() => onAct({ t: 'rest' })} className="inline-flex items-center gap-1.5 rounded-md border border-gold/30 px-3 py-1.5 text-sm text-parchment hover:bg-gold/10 disabled:opacity-50">
              <BedDouble className="h-4 w-4 text-gold" /> Sleep until dawn
            </button>
          )}
          <button type="button" disabled={busy} onClick={() => onAct({ t: 'wait' })} className="inline-flex items-center gap-1.5 rounded-md border border-gold/30 px-3 py-1.5 text-sm text-parchment hover:bg-gold/10 disabled:opacity-50">
            <Hourglass className="h-4 w-4 text-gold" /> Wait two hours
          </button>
        </div>

        {region.here.length === 0 && <p className="text-sm italic text-parchment-muted">Nothing here calls to you right now. Check your mission log, or travel on.</p>}

        {region.here.map((card) => {
          const Icon = KIND_ICON[card.kind]
          return (
            <article key={card.id} className="space-y-3 rounded-lg border border-gold/15 bg-teal-deep/50 p-4">
              <header className="flex items-start gap-2">
                <Icon className="mt-1 h-4 w-4 shrink-0 text-gold" />
                <div>
                  <h3 className="font-serif text-lg text-parchment">
                    {card.title}
                    {card.optional && <span className="ml-2 align-middle text-[10px] uppercase tracking-wider text-parchment-muted">optional</span>}
                  </h3>
                  <p className="text-sm text-parchment-muted">{card.brief}</p>
                </div>
              </header>
              {card.callback && <p className="border-l-2 border-gold/40 pl-3 font-serif text-sm italic text-gold/90">{card.callback}</p>}
              {card.status === 'waiting' ? (
                <p className="text-sm text-parchment-muted">
                  This can only happen at {card.phases?.join(' or ')}. It is {region.clock.phase} now.
                </p>
              ) : card.kind === 'talk' ? (
                <Conversation card={card} art={art} busy={busy} onTalk={(topic) => onAct({ t: 'talk', mission: card.id, topic })} speak={speak} />
              ) : card.kind === 'search' || card.kind === 'journey' ? (
                <button type="button" disabled={busy} onClick={() => onAct({ t: 'search', mission: card.id })} className="btn-fantasy text-sm">
                  {card.search ?? 'Look around'}
                </button>
              ) : card.kind === 'puzzle' || card.kind === 'fray' ? (
                <button type="button" disabled={busy} onClick={() => onPuzzle(card)} className="btn-fantasy text-sm">
                  {card.kind === 'fray' ? 'Step into the Fray' : 'Study it'}
                  {card.puzzle?.attempts ? ` · attempt ${card.puzzle.attempts + 1}` : ''}
                </button>
              ) : card.kind === 'claim' ? (
                <button type="button" disabled={busy} onClick={() => onAct({ t: 'claim', arc: card.arc })} className="btn-fantasy text-sm">
                  <Sparkles className="mr-1.5 inline h-4 w-4" /> Bring the pieces together
                </button>
              ) : card.kind === 'encounter' && card.encounter ? (
                <div className="flex gap-4">
                  <Art src={art[card.encounter.artKey]} alt={card.encounter.name} className="h-24 w-24 shrink-0 rounded-lg border border-red-500/30" />
                  <div className="space-y-2">
                    <p className="font-serif text-parchment">{card.encounter.name}</p>
                    <p className="text-sm text-parchment-muted">{card.encounter.description}</p>
                    <button type="button" disabled={busy} onClick={() => onAct({ t: 'engage', mission: card.id })} className="inline-flex items-center gap-1.5 rounded-md bg-red-900/60 px-4 py-2 text-sm text-parchment hover:bg-red-800/70 disabled:opacity-50">
                      <Swords className="h-4 w-4" /> Face it
                    </button>
                  </div>
                </div>
              ) : null}
            </article>
          )
        })}
      </div>
    </section>
  )
}
