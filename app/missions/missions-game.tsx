'use client'

import dynamic from 'next/dynamic'
import { useCallback, useEffect, useState, useTransition } from 'react'
import { Box, Clock, Heart, RotateCcw, Volume2, VolumeX, X } from 'lucide-react'
import { toast } from '@/components/ui/sonner'
import { confirmDialog } from '@/components/ui/confirm-dialog'
import { missionAct, restartMissions, type DeckOption, type MissionResult } from '@/lib/actions/missions'
import type { ArcView, MissionCardView, MissionEvent, MissionView } from '@/lib/missions/view'
import { CombatPanel } from './parts/combat-panel'
import { LogPanel } from './parts/log-panel'
import { PartyBar } from './parts/party-bar'
import { PuzzlePanel } from './parts/puzzles/puzzle-panel'
import { RegionMap } from './parts/region-map'
import { ScenePanel } from './parts/scene-panel'
import { useMissionArt, useMissionAudio } from './parts/use-media'

const ModelViewer = dynamic(() => import('@/components/3d/model-viewer').then((m) => m.ModelViewer), { ssr: false })

type Overlay = { kind: 'mission'; card: MissionCardView } | { kind: 'resonance'; arc: ArcView } | { kind: 'survey' } | null

const PHASE_LABEL = { dawn: 'Dawn', day: 'Day', dusk: 'Dusk', night: 'Night' } as const

const EVENT_SOUND: Partial<Record<MissionEvent['kind'], string>> = {
  solved: 'solve',
  failed: 'fail',
  clue: 'clue',
  claim: 'claim',
  victory: 'hit',
  defeat: 'hurt',
  echo: 'solve',
}

export function MissionsGame({ initial }: { initial: MissionResult & { view: MissionView } }) {
  const [view, setView] = useState(initial.view)
  const [deck, setDeck] = useState<DeckOption[]>(initial.deck ?? [])
  const [overlay, setOverlay] = useState<Overlay>(null)
  const [sound, setSound] = useState(false)
  const [pending, startTransition] = useTransition()
  const { art, want, merge } = useMissionArt(initial.art ?? {})
  const { sfx, speak, credit } = useMissionAudio(view.active, sound)

  const region = view.region
  useEffect(() => {
    want([
      ...view.party.map((p) => p.artKey),
      region.location.artKey,
      ...region.here.flatMap((m) => [m.npc?.artKey, m.encounter?.artKey]),
      region.encounter?.artKey,
      ...region.arcs.filter((a) => a.status === 'claimed').map((a) => a.artKey),
      ...view.journal.slice(-6).map((j) => j.artKey),
    ])
  }, [view, region, want])

  const apply = useCallback(
    (result: MissionResult, closeOn?: MissionEvent['kind'][]) => {
      if (result.view) setView(result.view)
      if (result.deck) setDeck(result.deck)
      merge(result.art)
      if (result.error) toast.error(result.error)
      for (const e of result.events ?? []) {
        if (e.kind === 'failed' || e.kind === 'defeat') toast.error(e.text)
        else if (e.kind !== 'info') toast.success(e.text)
        const cue = EVENT_SOUND[e.kind]
        if (cue) void sfx(cue)
      }
      if (closeOn && result.events?.some((e) => closeOn.includes(e.kind))) setOverlay(null)
    },
    [merge, sfx],
  )

  const act = useCallback(
    (action: Record<string, unknown>, closeOn?: MissionEvent['kind'][]) => {
      startTransition(async () => {
        if (action.t === 'travel') void sfx('travel')
        apply(await missionAct(action), closeOn)
      })
    },
    [apply, sfx],
  )

  async function restart() {
    const ok = await confirmDialog({
      title: 'Start the Eight Fares over?',
      description: 'Every traveler, clue and Shard will be forgotten. This cannot be undone.',
      confirmLabel: 'Start over',
      destructive: true,
    })
    if (ok) startTransition(async () => apply(await restartMissions()))
  }

  const t = region.traveler
  const heroArt = t.portrait ?? art[t.artKey] ?? null

  return (
    <div className="mx-auto max-w-7xl space-y-5 px-4 py-6 sm:px-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex items-center gap-4">
          {heroArt ? (
            // eslint-disable-next-line @next/next/no-img-element -- generated portrait from Storage
            <img src={heroArt} alt={t.name} className="h-16 w-16 rounded-full border-2 border-gold/60 object-cover" />
          ) : (
            <span className="h-16 w-16 animate-pulse rounded-full bg-teal-mid" />
          )}
          <div>
            <p className="text-[11px] uppercase tracking-[0.2em] text-gold/80">
              {region.name} · {region.sub}
            </p>
            <h1 className="font-serif text-3xl text-parchment">{t.name}</h1>
            <p className="text-sm text-parchment-muted">
              {t.epithet} · {t.abilityName}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <span className="flex items-center gap-1.5 rounded-full border border-gold/20 px-3 py-1 text-parchment">
            <Clock className="h-4 w-4 text-gold" /> Day {region.clock.day} · {PHASE_LABEL[region.clock.phase]} · {region.clock.time}
          </span>
          <span className="flex items-center gap-1.5 rounded-full border border-gold/20 px-3 py-1 text-parchment">
            <Heart className="h-4 w-4 text-red-400" /> {t.hp}/{t.maxHp}
          </span>
          {region.model3d && (
            <button type="button" onClick={() => setOverlay({ kind: 'survey' })} className="flex items-center gap-1.5 rounded-full border border-gold/30 px-3 py-1 text-gold hover:bg-gold/10">
              <Box className="h-4 w-4" /> Survey the region
            </button>
          )}
          <button type="button" onClick={() => setSound((s) => !s)} aria-label={sound ? 'Mute' : 'Sound on'} className="rounded-full border border-gold/30 p-1.5 text-gold hover:bg-gold/10">
            {sound ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
          </button>
          <button type="button" onClick={() => void restart()} aria-label="Start over" className="rounded-full border border-gold/20 p-1.5 text-parchment-muted hover:text-parchment">
            <RotateCcw className="h-4 w-4" />
          </button>
        </div>
      </header>

      <PartyBar view={view} art={art} deck={deck} busy={pending} onAct={act} />

      {view.message && (
        <p aria-live="polite" className="whitespace-pre-line rounded-lg border-l-2 border-gold/50 bg-teal-rich/60 px-4 py-3 font-serif text-[15px] italic leading-relaxed text-parchment">
          {view.message}
        </p>
      )}

      <div className="grid gap-5 lg:grid-cols-[1.2fr_1fr]">
        <div className="space-y-5">
          <RegionMap key={region.id} region={region} portrait={heroArt} busy={pending || Boolean(region.encounter)} onTravel={(to) => act({ t: 'travel', to })} />
          <LogPanel view={view} art={art} onTravel={(to) => act({ t: 'travel', to })} onResonate={(arc) => setOverlay({ kind: 'resonance', arc })} />
        </div>
        <div className="space-y-5">
          {region.encounter ? (
            <CombatPanel region={region} art={art} busy={pending} onFight={(move) => act({ t: 'fight', move })} />
          ) : (
            <ScenePanel region={region} art={art} busy={pending} onAct={act} onPuzzle={(card) => setOverlay({ kind: 'mission', card })} speak={(key) => void speak(key)} />
          )}
        </div>
      </div>

      {credit && <p className="text-center text-[11px] text-parchment-muted/70">Ambience: {credit}</p>}

      {overlay && (
        <div className="fixed inset-0 z-[60] flex items-start justify-center overflow-y-auto bg-black/75 p-3 backdrop-blur-sm sm:p-8" role="dialog" aria-modal="true">
          <div className="relative w-full max-w-3xl rounded-xl border border-gold/30 bg-teal-deep p-4 shadow-2xl sm:p-6">
            <button type="button" onClick={() => setOverlay(null)} aria-label="Close" className="absolute right-3 top-3 rounded-full p-1.5 text-parchment-muted hover:text-parchment">
              <X className="h-5 w-5" />
            </button>
            {overlay.kind === 'survey' && region.model3d && (
              <>
                <h2 className="mb-3 font-serif text-2xl text-parchment">{region.name} from above</h2>
                <ModelViewer modelUrl={region.model3d} className="h-[60vh] w-full rounded-lg" autoRotate />
              </>
            )}
            {overlay.kind === 'mission' && (() => {
              const live = region.here.find((c) => c.id === overlay.card.id) ?? overlay.card
              return live.puzzle ? (
                <>
                  <h2 className="mb-1 pr-8 font-serif text-2xl text-parchment">{live.title}</h2>
                  <PuzzlePanel
                    view={live.puzzle.view}
                    hints={live.puzzle.hints}
                    prompt={live.puzzle.prompt}
                    attempts={live.puzzle.attempts}
                    busy={pending}
                    mapImage={region.mapImage}
                    onSubmit={(answer) => act({ t: 'solve', mission: live.id, answer }, ['solved', 'defeat'])}
                  />
                </>
              ) : null
            })()}
            {overlay.kind === 'resonance' && (() => {
              const arc = region.arcs.find((a) => a.id === overlay.arc.id)
              return arc?.resonance ? (
                <>
                  <h2 className="mb-1 pr-8 font-serif text-2xl text-parchment">
                    {arc.shardName} · resonance layer {arc.resonance.layer}
                  </h2>
                  <PuzzlePanel
                    view={arc.resonance.view}
                    hints={arc.resonance.hints}
                    prompt={arc.resonance.prompt}
                    busy={pending}
                    mapImage={region.mapImage}
                    onSubmit={(answer) => act({ t: 'resonate', arc: arc.id, answer })}
                  />
                </>
              ) : null
            })()}
          </div>
        </div>
      )}
    </div>
  )
}
