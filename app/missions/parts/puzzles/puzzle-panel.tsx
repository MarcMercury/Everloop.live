'use client'

import type { PuzzleHint, PuzzleView } from '@/lib/missions/puzzles'
import { BellSequence } from './bell-sequence'
import { FrayMaze } from './fray-maze'
import { GlyphCipher } from './glyph-cipher'
import { LightMirrors } from './light-mirrors'
import { MapBearing } from './map-bearing'
import { ShardMosaic } from './shard-mosaic'
import { HintList } from './shared'
import { SigilDial } from './sigil-dial'
import { StarWeave } from './star-weave'
import { TideDials } from './tide-dials'

export interface PuzzlePanelProps {
  view: PuzzleView
  hints: PuzzleHint[]
  prompt: string
  busy: boolean
  onSubmit: (answer: unknown) => void
  mapImage: string | null
  attempts?: number
}

/** Types whose component already lays the earned clues out beside the puzzle. */
const SHOWS_OWN_HINTS = new Set<PuzzleView['type']>(['sigil-dial', 'bell-sequence', 'map-bearing', 'tide-dials', 'glyph-cipher', 'star-weave'])

function PuzzleBody({ view, hints, busy, onSubmit, mapImage }: Omit<PuzzlePanelProps, 'prompt' | 'attempts'>) {
  const common = { hints, busy, onSubmit, mapImage }
  switch (view.type) {
    case 'sigil-dial':
      return <SigilDial data={view.data} {...common} />
    case 'bell-sequence':
      return <BellSequence data={view.data} {...common} />
    case 'map-bearing':
      return <MapBearing data={view.data} {...common} />
    case 'light-mirrors':
      return <LightMirrors data={view.data} {...common} />
    case 'tide-dials':
      return <TideDials data={view.data} {...common} />
    case 'glyph-cipher':
      return <GlyphCipher data={view.data} {...common} />
    case 'star-weave':
      return <StarWeave data={view.data} {...common} />
    case 'shard-mosaic':
      return <ShardMosaic data={view.data} {...common} />
    case 'fray-maze':
      return <FrayMaze data={view.data} {...common} />
    default: {
      const never: never = view
      return <p className="text-sm text-parchment-muted">This lock is unfamiliar. ({JSON.stringify(never)})</p>
    }
  }
}

export function PuzzlePanel({ view, hints, prompt, busy, onSubmit, mapImage, attempts = 0 }: PuzzlePanelProps) {
  return (
    <div className="space-y-4 rounded-2xl border border-gold/15 bg-teal-rich/80 p-3 sm:p-5">
      <p className="font-serif text-base italic leading-relaxed text-parchment sm:text-lg">{prompt}</p>
      {!SHOWS_OWN_HINTS.has(view.type) && <HintList hints={hints} />}
      <PuzzleBody key={JSON.stringify(view)} view={view} hints={hints} busy={busy} onSubmit={onSubmit} mapImage={mapImage} />
      {attempts > 0 && (
        <p className="text-right text-xs text-parchment-muted">
          {attempts} {attempts === 1 ? 'attempt' : 'attempts'} so far
        </p>
      )}
    </div>
  )
}
