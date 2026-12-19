'use client'

import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Undo } from 'lucide-react'
import { walkMaze } from '@/lib/missions/puzzles/weaves'
import { DIRS, type MazeView } from '@/lib/missions/puzzles/types'
import { ActionBar, GhostButton } from './shared'
import type { PuzzleProps } from './types'

const U = 10
const KEYS: Record<string, string> = { ArrowUp: 'N', w: 'N', ArrowRight: 'E', d: 'E', ArrowDown: 'S', s: 'S', ArrowLeft: 'W', a: 'W' }
const SIDE: Array<[number, number, number, number]> = [
  [0, 0, 1, 0],
  [1, 0, 1, 1],
  [0, 1, 1, 1],
  [0, 0, 0, 1],
]
const FRAY_CSS = `
@keyframes fray-wobble { 0%,100% { transform: rotate(-6deg); opacity: .9 } 30% { transform: rotate(9deg); opacity: .5 } 60% { transform: rotate(-13deg); opacity: 1 } 80% { transform: rotate(4deg); opacity: .4 } }
@keyframes fray-shimmer { 0% { opacity: 0 } 15% { opacity: .95 } 100% { opacity: 0 } }
.fray-compass { animation: fray-wobble var(--fray-speed) ease-in-out infinite; transform-origin: center }
.fray-shimmer { animation: fray-shimmer 1.6s ease-out forwards; opacity: 0 }
.fray-warp { filter: hue-rotate(var(--fray-hue)) saturate(1.1); transform: skewX(var(--fray-skew)); transition: filter 1s ease, transform 1s ease }
@media (prefers-reduced-motion: reduce) {
  .fray-compass { animation: none }
  .fray-shimmer { animation: none; opacity: .6 }
  .fray-warp { filter: hue-rotate(var(--fray-hue)); transform: none; transition: none }
}`

const PAD = [
  { l: 'N', Icon: ArrowUp, area: 'col-start-2 row-start-1', name: 'north' },
  { l: 'W', Icon: ArrowLeft, area: 'col-start-1 row-start-2', name: 'west' },
  { l: 'E', Icon: ArrowRight, area: 'col-start-3 row-start-2', name: 'east' },
  { l: 'S', Icon: ArrowDown, area: 'col-start-2 row-start-3', name: 'south' },
] as const

export function FrayMaze({ data, busy, onSubmit }: PuzzleProps<MazeView>) {
  const { size } = data
  const [inputs, setInputs] = useState('')
  const submitted = useRef(false)
  const live = useRef('')
  const { cell, trail, solved } = walkMaze(data, inputs)
  const segment = Math.floor(inputs.length / data.every)
  const at = { x: cell % size, y: Math.floor(cell / size) }
  const exit = size * size - 1
  const visible = (c: number) => data.sight === null || Math.max(Math.abs((c % size) - at.x), Math.abs(Math.floor(c / size) - at.y)) <= data.sight
  const center = (c: number) => `${(c % size) * U + U / 2},${Math.floor(c / size) * U + U / 2}`

  const move = (letter: string) => {
    if (busy || submitted.current || live.current.length >= 6000) return
    const next = live.current + letter
    live.current = next
    setInputs(next)
    if (walkMaze(data, next).solved) {
      submitted.current = true
      onSubmit(next)
    }
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null
      if (e.altKey || e.ctrlKey || e.metaKey || t?.closest('input, textarea, select, [contenteditable="true"]')) return
      const letter = KEYS[e.key.length === 1 ? e.key.toLowerCase() : e.key]
      if (!letter) return
      e.preventDefault()
      move(letter)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const warp = { '--fray-hue': `${Math.min(segment * 14, 150)}deg`, '--fray-skew': `${Math.min(segment * 0.5, 4)}deg`, '--fray-speed': `${Math.max(1.6, 9 - segment)}s` } as CSSProperties

  return (
    <div className="space-y-4" style={warp}>
      <style href="everloop-fray-maze" precedence="medium">
        {FRAY_CSS}
      </style>
      <p className="text-sm text-parchment-muted">Find the way out through the far corner. Arrow keys or W A S D — though here, north does not always stay north.</p>
      <div className="relative mx-auto w-full max-w-[440px]">
        <svg viewBox={`-2 -2 ${size * U + 4} ${size * U + 4}`} className="fray-warp h-auto w-full rounded-xl bg-[#081414]" role="img" aria-label={solved ? 'You have reached the way out.' : `Maze, ${trail.length - 1} cells walked.`}>
          {Array.from({ length: size * size }, (_, c) =>
            visible(c) ? <rect key={`f${c}`} x={(c % size) * U} y={Math.floor(c / size) * U} width={U} height={U} fill="#142828" /> : null,
          )}
          <rect x={(exit % size) * U + 2} y={Math.floor(exit / size) * U + 2} width={U - 4} height={U - 4} rx={1.5} fill="#d4a84b" opacity={visible(exit) ? 0.85 : 0.3} />
          <polyline points={trail.map(center).join(' ')} fill="none" stroke="#d4a84b" strokeOpacity={0.35} strokeWidth={1.6} strokeLinejoin="round" strokeLinecap="round" />
          {Array.from({ length: size * size }, (_, c) =>
            visible(c)
              ? DIRS.map((d, k) =>
                  data.open[c] & d.bit ? null : (
                    <line
                      key={`${c}-${k}`}
                      x1={((c % size) + SIDE[k][0]) * U}
                      y1={(Math.floor(c / size) + SIDE[k][1]) * U}
                      x2={((c % size) + SIDE[k][2]) * U}
                      y2={(Math.floor(c / size) + SIDE[k][3]) * U}
                      stroke="#a89888"
                      strokeWidth={1}
                      strokeLinecap="round"
                    />
                  ),
                )
              : null,
          )}
          <circle cx={at.x * U + U / 2} cy={at.y * U + U / 2} r={3} fill="#fff3cf" stroke="#d4a84b" strokeWidth={0.8} />
        </svg>
        {segment > 0 && !solved && (
          <p key={segment} className="fray-shimmer pointer-events-none absolute inset-x-0 top-3 text-center font-serif text-sm italic text-gold drop-shadow-[0_0_6px_rgba(0,0,0,0.9)]">
            The Fray shifts…
          </p>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-center gap-6">
        <div className="grid grid-cols-3 grid-rows-3 gap-1" role="group" aria-label="Move">
          {PAD.map(({ l, Icon, area, name }) => (
            <button
              key={l}
              type="button"
              disabled={busy || solved}
              onClick={() => move(l)}
              aria-label={`Step ${name}`}
              className={`${area} flex h-12 w-12 items-center justify-center rounded-md border border-gold/25 bg-teal-rich text-gold hover:bg-gold/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold/60 disabled:opacity-40`}
            >
              <Icon className="h-5 w-5" />
            </button>
          ))}
          <svg viewBox="-20 -20 40 40" className="col-start-2 row-start-2 h-12 w-12" aria-hidden="true">
            <g className="fray-compass">
              <path d="M 0 -17 L 4 0 L 0 17 L -4 0 Z" fill="#a89888" opacity={0.5} />
              <path d="M 0 -17 L 4 0 L -4 0 Z" fill="#d4a84b" />
              <path d="M -17 0 L 0 3 L 17 0 L 0 -3 Z" fill="#a89888" opacity={0.35} />
            </g>
          </svg>
        </div>
      </div>

      <ActionBar>
        <GhostButton
          onClick={() => {
            submitted.current = false
            live.current = ''
            setInputs('')
          }}
          disabled={busy || !inputs.length}
          label="Retreat to the start"
        >
          <Undo className="h-4 w-4" /> Retreat
        </GhostButton>
        <span className="ml-auto text-xs text-parchment-muted" aria-live="polite">
          {solved ? 'You step out of the Fray.' : `${inputs.length} steps taken`}
        </span>
      </ActionBar>
    </div>
  )
}
