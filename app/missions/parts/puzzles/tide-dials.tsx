'use client'

import { useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import type { TideView } from '@/lib/missions/puzzles/types'
import { ActionBar, HintList, SubmitButton } from './shared'
import type { PuzzleProps } from './types'

const mod = (v: number, n: number) => ((v % n) + n) % n

function DialFace({ count, step }: { count: number; step: number }) {
  const sel = mod(step, count)
  return (
    <svg viewBox="-50 -50 100 100" className="h-28 w-28" aria-hidden="true">
      <circle r={46} fill="#0d1f1f" stroke="#d4a84b" strokeOpacity={0.3} />
      <g
        className="motion-safe:transition-transform motion-safe:duration-500 motion-safe:ease-out"
        style={{ transform: `rotate(${(-step * 360) / count}deg)`, transformOrigin: '0px 0px', transformBox: 'view-box' }}
      >
        {Array.from({ length: count }, (_, i) => (
          <g key={i} transform={`rotate(${(i * 360) / count})`}>
            <line y1={-42} y2={i === 0 ? -32 : -36} stroke={i === sel ? '#d4a84b' : '#a89888'} strokeWidth={i === 0 ? 2.4 : 1.4} strokeLinecap="round" />
            <text y={-24} textAnchor="middle" fontSize={7} fill={i === sel ? '#d4a84b' : '#a89888'} opacity={i === sel ? 1 : 0.55}>
              {i + 1}
            </text>
          </g>
        ))}
        <circle r={12} fill="#142828" stroke="#d4a84b" strokeOpacity={0.3} />
      </g>
      <path d="M -4 -49 L 4 -49 L 0 -42 Z" fill="#d4a84b" />
    </svg>
  )
}

export function TideDials({ data, hints, busy, onSubmit }: PuzzleProps<TideView>) {
  const [steps, setSteps] = useState<number[]>(() => data.dials.map(() => 0))
  const turn = (i: number, by: number) => setSteps((s) => s.map((v, j) => (j === i ? v + by : v)))
  const selected = data.dials.map((d, i) => mod(steps[i], d.labels.length))

  return (
    <div className="space-y-4">
      <HintList hints={hints} empty="You do not yet know the hour this lock remembers." />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {data.dials.map((dial, i) => (
          <div key={dial.name} className="flex flex-col items-center gap-1 rounded-lg border border-gold/15 bg-teal-rich/60 p-2" role="group" aria-label={`${dial.name} dial`}>
            <span className="font-serif text-sm tracking-wide text-parchment">{dial.name}</span>
            <DialFace count={dial.labels.length} step={steps[i]} />
            <div className="flex w-full items-center justify-between gap-1">
              <button
                type="button"
                onClick={() => turn(i, -1)}
                disabled={busy}
                aria-label={`Turn the ${dial.name} dial back`}
                className="rounded-md p-1.5 text-gold hover:bg-gold/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold/60"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <span className="min-h-[2.5em] flex-1 text-center text-xs leading-tight text-parchment-dark" aria-live="polite">
                {dial.labels[selected[i]]}
              </span>
              <button
                type="button"
                onClick={() => turn(i, 1)}
                disabled={busy}
                aria-label={`Turn the ${dial.name} dial forward`}
                className="rounded-md p-1.5 text-gold hover:bg-gold/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold/60"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            </div>
          </div>
        ))}
      </div>
      <ActionBar>
        <SubmitButton busy={busy} onClick={() => onSubmit(selected)} label="Set the dials" />
      </ActionBar>
    </div>
  )
}
