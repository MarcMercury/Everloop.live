'use client'

import { useState } from 'react'
import { Eraser } from 'lucide-react'
import type { WeaveView } from '@/lib/missions/puzzles/types'
import { isAdjacent, toggleEdge } from './logic'
import { ActionBar, GhostButton, HintList, SubmitButton } from './shared'
import type { PuzzleProps } from './types'

const U = 20

export function StarWeave({ data, hints, busy, onSubmit }: PuzzleProps<WeaveView>) {
  const { size } = data
  const [edges, setEdges] = useState<Array<[number, number]>>([])
  const [selected, setSelected] = useState<number | null>(null)
  const pos = (n: number) => ({ x: (n % size) * U + U / 2, y: Math.floor(n / size) * U + U / 2 })
  const nodes = Array.from({ length: size * size }, (_, n) => n)

  const tap = (n: number) => {
    if (selected === null || selected === n) {
      setSelected(selected === n ? null : n)
      return
    }
    if (isAdjacent(size, selected, n)) setEdges((e) => toggleEdge(e, selected, n))
    setSelected(n)
  }

  const degree = (n: number) => edges.filter(([a, b]) => a === n || b === n).length

  return (
    <div className="space-y-4">
      <HintList hints={hints} empty="You have seen none of this constellation yet." />
      <p className="text-sm text-parchment-muted">Tap a star, then a neighbouring star (diagonals too) to draw or unpick the thread between them.</p>
      <div className="relative mx-auto aspect-square w-full max-w-[340px]">
        <svg viewBox={`0 0 ${size * U} ${size * U}`} className="absolute inset-0 h-full w-full rounded-xl bg-teal-deep" aria-hidden="true">
          {selected !== null &&
            nodes
              .filter((n) => isAdjacent(size, selected, n))
              .map((n) => <line key={`p${n}`} x1={pos(selected).x} y1={pos(selected).y} x2={pos(n).x} y2={pos(n).y} stroke="#a89888" strokeOpacity={0.18} strokeWidth={0.6} strokeDasharray="1.5 1.5" />)}
          {edges.map(([a, b]) => (
            <g key={`${a}-${b}`}>
              <line x1={pos(a).x} y1={pos(a).y} x2={pos(b).x} y2={pos(b).y} stroke="#d4a84b" strokeOpacity={0.3} strokeWidth={3} strokeLinecap="round" />
              <line x1={pos(a).x} y1={pos(a).y} x2={pos(b).x} y2={pos(b).y} stroke="#f2cc86" strokeWidth={1.1} strokeLinecap="round" />
            </g>
          ))}
          {nodes.map((n) => (
            <g key={n}>
              {selected === n && <circle cx={pos(n).x} cy={pos(n).y} r={4.2} fill="none" stroke="#d4a84b" strokeWidth={0.8} className="motion-safe:animate-pulse" />}
              <circle cx={pos(n).x} cy={pos(n).y} r={degree(n) ? 2.2 : 1.6} fill={degree(n) ? '#fff3cf' : '#a89888'} />
            </g>
          ))}
        </svg>
        {nodes.map((n) => (
          <button
            key={n}
            type="button"
            disabled={busy}
            onClick={() => tap(n)}
            aria-pressed={selected === n}
            aria-label={`Star at column ${(n % size) + 1}, row ${Math.floor(n / size) + 1}${degree(n) ? `, ${degree(n)} threads` : ''}`}
            className="absolute rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold/70"
            style={{ left: `${((n % size) / size) * 100}%`, top: `${(Math.floor(n / size) / size) * 100}%`, width: `${100 / size}%`, height: `${100 / size}%` }}
          />
        ))}
      </div>
      <ActionBar>
        <SubmitButton busy={busy} disabled={!edges.length} onClick={() => onSubmit(edges.map(([a, b]) => [Math.min(a, b), Math.max(a, b)]))} label="Weave it" />
        <GhostButton
          onClick={() => {
            setEdges([])
            setSelected(null)
          }}
          disabled={busy || !edges.length}
          label="Clear every thread"
        >
          <Eraser className="h-4 w-4" /> Clear
        </GhostButton>
        <span className="ml-auto text-xs text-parchment-muted">{edges.length} threads</span>
      </ActionBar>
    </div>
  )
}
