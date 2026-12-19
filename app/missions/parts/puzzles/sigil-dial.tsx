'use client'

import { useState } from 'react'
import { Link2, RotateCcw, Undo2 } from 'lucide-react'
import { GLYPHS } from '@/lib/missions/glyphs'
import type { SigilView } from '@/lib/missions/puzzles/types'
import { Glyph } from '../glyph'
import { RING_SIZE, sigilTurns } from './logic'
import { ActionBar, GhostButton, HintList, SubmitButton } from './shared'
import type { PuzzleProps } from './types'

const STEP_DEG = 360 / RING_SIZE

function RuneMark({ id, size }: { id: number; size: number }) {
  return (
    <g transform={`scale(${size / 3}) translate(-1 -1)`}>
      {(GLYPHS[id] ?? []).map(([x1, y1, x2, y2], i) => (
        <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke="currentColor" strokeWidth={0.22} strokeLinecap="round" />
      ))}
    </g>
  )
}

function ringName(r: number, count: number) {
  if (r === 0) return 'outermost ring'
  if (r === count - 1) return 'innermost ring'
  return `ring ${r + 1} from the outside`
}

export function SigilDial({ data, hints, busy, onSubmit }: PuzzleProps<SigilView>) {
  const [presses, setPresses] = useState<number[]>([])
  const turns = sigilTurns(data, presses)
  const n = data.rings.length
  const w = Math.min(20, 78 / n)
  const radius = (r: number) => 92 - w * (r + 0.5)
  const press = (r: number) => setPresses((p) => [...p, r])

  return (
    <div className="space-y-4">
      <HintList hints={hints} empty="You carry no record of the sigil yet. Its runes may be written somewhere in this region." />

      <div className="mx-auto w-full max-w-[360px]">
        <svg viewBox="-100 -100 200 200" className="h-auto w-full select-none" aria-hidden="true">
          <circle r={95} fill="#0d1f1f" stroke="#d4a84b" strokeOpacity={0.25} />
          <rect x={-w * 0.45} y={-93} width={w * 0.9} height={w * n + 1} rx={2} fill="#d4a84b" fillOpacity={0.08} stroke="#d4a84b" strokeOpacity={0.25} strokeWidth={0.4} />
          <path d="M -5 -99.5 L 5 -99.5 L 0 -93 Z" fill="#d4a84b" />
          {data.rings.map((ring, r) => (
            <g key={r}>
              <circle r={radius(r)} fill="none" stroke={r % 2 ? '#142828' : '#1a3333'} strokeWidth={w - 0.6} />
              <g
                className="text-parchment-dark motion-safe:transition-transform motion-safe:duration-500 motion-safe:ease-out"
                style={{ transform: `rotate(${-turns[r] * STEP_DEG}deg)`, transformOrigin: '0px 0px', transformBox: 'view-box' }}
              >
                {ring.map((glyph, k) => (
                  <g key={k} transform={`rotate(${k * STEP_DEG}) translate(0 ${-radius(r)})`}>
                    <RuneMark id={glyph} size={Math.min(w * 0.62, ((2 * Math.PI * radius(r)) / RING_SIZE) * 0.5)} />
                  </g>
                ))}
              </g>
              <circle
                r={radius(r)}
                fill="none"
                strokeWidth={w}
                pointerEvents="stroke"
                className="cursor-pointer stroke-transparent transition-colors hover:stroke-gold/10"
                onClick={() => !busy && press(r)}
              />
            </g>
          ))}
          {data.links.map((link, r) =>
            link && r + 1 < n ? <Link2 key={r} x={92 - w * (r + 1) - 3.5} y={-3.5} width={7} height={7} className="text-gold" /> : null,
          )}
          <circle r={Math.max(4, 92 - w * n - 2)} fill="#0d1f1f" stroke="#d4a84b" strokeOpacity={0.2} />
        </svg>
      </div>

      <div className="space-y-1.5">
        <p className="text-center text-xs text-parchment-muted">Under the notch, outermost to innermost — tap a rune (or its ring) to turn that ring.</p>
        <div className="flex flex-wrap items-center justify-center gap-1">
          {data.rings.map((ring, r) => (
            <span key={r} className="flex items-center gap-1">
              <button
                type="button"
                disabled={busy}
                onClick={() => press(r)}
                aria-label={`Turn the ${ringName(r, n)}`}
                className="rounded-md border border-gold/25 bg-teal-deep/70 p-1.5 text-gold transition-colors hover:bg-gold/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold/60"
              >
                <Glyph id={ring[((turns[r] % RING_SIZE) + RING_SIZE) % RING_SIZE]} size={30} />
              </button>
              {data.links[r] > 0 && r + 1 < n && (
                <Link2 className="h-3.5 w-3.5 text-gold/70" aria-label="This ring drags the next one with it" />
              )}
            </span>
          ))}
        </div>
      </div>

      <ActionBar>
        <SubmitButton busy={busy} disabled={!presses.length} onClick={() => onSubmit(presses)} />
        <GhostButton onClick={() => setPresses((p) => p.slice(0, -1))} disabled={busy || !presses.length} label="Undo last turn">
          <Undo2 className="h-4 w-4" /> Undo
        </GhostButton>
        <GhostButton onClick={() => setPresses([])} disabled={busy || !presses.length} label="Reset the rings">
          <RotateCcw className="h-4 w-4" /> Reset
        </GhostButton>
        <span className="ml-auto text-xs text-parchment-muted">{presses.length} turns</span>
      </ActionBar>
    </div>
  )
}
