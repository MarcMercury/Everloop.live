'use client'

import { useState } from 'react'
import { RotateCcw } from 'lucide-react'
import { mosaicSolved, rotateMask } from '@/lib/missions/puzzles/weaves'
import type { MosaicView } from '@/lib/missions/puzzles/types'
import { litTiles } from './logic'
import { ActionBar, GhostButton, SubmitButton } from './shared'
import type { PuzzleProps } from './types'

const SIDES = ['north', 'east', 'south', 'west']
// A cracked vein from the tile's heart to its north edge; rotated for the other sides.
const VEIN = 'M 50 50 L 45 34 L 54 20 L 50 0'

function Tile({ mask, lit, whole }: { mask: number; lit: boolean; whole: boolean }) {
  const color = whole ? '#fff3cf' : lit ? '#d4a84b' : '#5f7a7a'
  return (
    <svg viewBox="0 0 100 100" className="h-full w-full" aria-hidden="true">
      {[0, 1, 2, 3].map((k) =>
        mask & (1 << k) ? (
          <g key={k} transform={`rotate(${k * 90} 50 50)`}>
            {lit && <path d={VEIN} fill="none" stroke="#d4a84b" strokeOpacity={0.35} strokeWidth={16} strokeLinejoin="round" strokeLinecap="round" />}
            <path d={VEIN} fill="none" stroke={color} strokeWidth={7} strokeLinejoin="round" strokeLinecap="round" />
          </g>
        ) : null,
      )}
      <path d="M 50 38 L 60 50 L 50 62 L 40 50 Z" fill={color} />
    </svg>
  )
}

export function ShardMosaic({ data, busy, onSubmit }: PuzzleProps<MosaicView>) {
  const { size, tiles } = data
  const [spins, setSpins] = useState<number[]>(() => tiles.map(() => 0))
  const turns = spins.map((s) => s % 4)
  const shown = tiles.map((m, i) => rotateMask(m, turns[i]))
  const lit = litTiles(size, shown)
  const whole = mosaicSolved(size, shown)
  const spin = (i: number) => setSpins((s) => s.map((v, j) => (j === i ? v + 1 : v)))

  return (
    <div className="space-y-4">
      <p className="text-sm text-parchment-muted">Turn the fragments until every vein meets another and the light runs from the first corner through the whole shard.</p>
      <div
        className={`mx-auto grid w-full max-w-[420px] gap-0.5 rounded-xl border p-1.5 transition-shadow duration-700 ${
          whole ? 'border-gold/60 bg-gold/10 shadow-[0_0_40px_rgba(212,168,75,0.35)]' : 'border-gold/15 bg-teal-deep'
        }`}
        style={{ gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))` }}
      >
        {tiles.map((m, i) => (
          <button
            key={i}
            type="button"
            disabled={busy}
            onClick={() => spin(i)}
            aria-label={`Fragment ${i + 1}: veins ${SIDES.filter((_, k) => shown[i] & (1 << k)).join(', ') || 'none'}${lit.has(i) ? ', lit' : ''}. Turn clockwise.`}
            className={`aspect-square rounded-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold/70 ${
              lit.has(i) ? 'bg-teal-mid' : 'bg-teal-rich hover:bg-teal-mid'
            }`}
          >
            <div
              className="h-full w-full motion-safe:transition-transform motion-safe:duration-300 motion-safe:ease-out"
              style={{ transform: `rotate(${spins[i] * 90}deg)` }}
            >
              <Tile mask={m} lit={lit.has(i)} whole={whole} />
            </div>
          </button>
        ))}
      </div>
      <p className="text-center text-xs text-parchment-muted" aria-live="polite">
        {whole ? <span className="text-gold">The shard is whole. It hums.</span> : `${lit.size} of ${tiles.length} fragments carry the light.`}
      </p>
      <ActionBar>
        <SubmitButton busy={busy} onClick={() => onSubmit(turns)} label="Set the shard" />
        <GhostButton onClick={() => setSpins(tiles.map(() => 0))} disabled={busy || spins.every((s) => s === 0)} label="Restore the fragments">
          <RotateCcw className="h-4 w-4" /> Reset
        </GhostButton>
      </ActionBar>
    </div>
  )
}
