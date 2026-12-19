'use client'

import { useState, type KeyboardEvent, type MouseEvent } from 'react'
import { Crosshair } from 'lucide-react'
import type { BearingView } from '@/lib/missions/puzzles/types'
import { ActionBar, HintList, SubmitButton } from './shared'
import type { PuzzleProps } from './types'

const GRID_BG =
  'linear-gradient(rgba(212,168,75,0.07) 1px, transparent 1px), linear-gradient(90deg, rgba(212,168,75,0.07) 1px, transparent 1px), radial-gradient(circle at 50% 45%, #1a3333, #0d1f1f 75%)'

const clamp = (v: number) => Math.min(100, Math.max(0, v))
const round1 = (v: number) => Math.round(v * 10) / 10

function parseDeg(raw: string): number | null {
  if (raw.trim() === '') return null
  const n = Number(raw)
  return Number.isFinite(n) ? ((n % 360) + 360) % 360 : null
}

export function MapBearing({ data, hints, busy, onSubmit, mapImage }: PuzzleProps<BearingView>) {
  const [degs, setDegs] = useState<string[]>(() => data.landmarks.map(() => ''))
  const [mark, setMark] = useState<{ x: number; z: number } | null>(null)

  const setDeg = (i: number, v: string) => setDegs((d) => d.map((old, j) => (j === i ? v : old)))

  const place = (e: MouseEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    setMark({ x: round1(clamp(((e.clientX - box.left) / box.width) * 100)), z: round1(clamp(((e.clientY - box.top) / box.height) * 100)) })
  }

  const nudge = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 5 : 1
    const delta: Record<string, [number, number]> = { ArrowUp: [0, -step], ArrowDown: [0, step], ArrowLeft: [-step, 0], ArrowRight: [step, 0] }
    const d = delta[e.key]
    if (!d) return
    e.preventDefault()
    setMark((m) => {
      const base = m ?? { x: 50, z: 50 }
      return { x: round1(clamp(base.x + d[0])), z: round1(clamp(base.z + d[1])) }
    })
  }

  return (
    <div className="space-y-4">
      <HintList hints={hints} empty="You have no bearings yet. Someone in this region may have taken them." />

      <div
        role="application"
        tabIndex={0}
        aria-label="Region map. Click, or use the arrow keys (Shift for larger steps), to place your mark."
        onClick={place}
        onKeyDown={nudge}
        className="relative aspect-[4/3] w-full cursor-crosshair select-none overflow-hidden rounded-xl border border-gold/20 bg-teal-deep focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold/60"
        style={
          mapImage
            ? { backgroundImage: `url(${JSON.stringify(mapImage)})`, backgroundSize: 'cover', backgroundPosition: 'center' }
            : { backgroundImage: GRID_BG, backgroundSize: '10% 10%, 10% 10%, 100% 100%' }
        }
      >
        <div className="pointer-events-none absolute inset-0 bg-teal-deep/25" />
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
          {data.landmarks.map((l, i) => {
            const deg = parseDeg(degs[i])
            if (deg === null) return null
            const rad = (deg * Math.PI) / 180
            const x2 = l.x + Math.sin(rad) * 200
            const z2 = l.z - Math.cos(rad) * 200
            return (
              <g key={l.name}>
                <line x1={l.x} y1={l.z} x2={x2} y2={z2} stroke="#d4a84b" strokeOpacity={0.25} strokeWidth={6} vectorEffect="non-scaling-stroke" />
                <line x1={l.x} y1={l.z} x2={x2} y2={z2} stroke="#f2cc86" strokeWidth={1.5} strokeDasharray="6 4" vectorEffect="non-scaling-stroke" />
              </g>
            )
          })}
        </svg>
        {data.landmarks.map((l) => (
          <div key={l.name} className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2" style={{ left: `${l.x}%`, top: `${l.z}%` }}>
            <span className="block h-3 w-3 rounded-full border-2 border-teal-deep bg-gold shadow-[0_0_8px_rgba(212,168,75,0.7)]" />
            <span className="absolute left-1/2 top-4 -translate-x-1/2 whitespace-nowrap rounded bg-teal-deep/80 px-1.5 py-0.5 text-[11px] text-parchment">{l.name}</span>
          </div>
        ))}
        {mark && (
          <Crosshair
            className="pointer-events-none absolute h-7 w-7 -translate-x-1/2 -translate-y-1/2 text-parchment drop-shadow-[0_0_4px_rgba(0,0,0,0.9)]"
            style={{ left: `${mark.x}%`, top: `${mark.z}%` }}
            aria-hidden="true"
          />
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        {data.landmarks.map((l, i) => {
          const deg = parseDeg(degs[i])
          return (
            <fieldset key={l.name} className="space-y-1.5 rounded-lg border border-gold/15 bg-teal-rich/60 p-3">
              <legend className="px-1 font-serif text-sm text-parchment">Bearing from {l.name}</legend>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={0}
                  max={359}
                  inputMode="numeric"
                  value={degs[i]}
                  placeholder="—"
                  onChange={(e) => setDeg(i, e.target.value)}
                  aria-label={`Bearing in degrees from ${l.name}`}
                  className="w-20 rounded-md border border-gold/25 bg-teal-deep px-2 py-1.5 text-parchment focus-glow"
                />
                <span className="text-sm text-parchment-muted">°</span>
                <input
                  type="range"
                  min={0}
                  max={359}
                  value={deg ?? 0}
                  onChange={(e) => setDeg(i, e.target.value)}
                  aria-label={`Bearing slider for ${l.name}`}
                  className="h-2 flex-1 cursor-pointer accent-gold"
                />
              </div>
            </fieldset>
          )
        })}
      </div>

      <p className="text-xs italic text-parchment-muted">0° is north, turning east. Mark where the lines meet — within a few paces is close enough.</p>
      <ActionBar>
        <SubmitButton busy={busy} disabled={!mark} onClick={() => mark && onSubmit({ x: mark.x, z: mark.z })} label="Search here" />
        {mark && <span className="text-xs text-parchment-muted">Mark at {mark.x.toFixed(0)}, {mark.z.toFixed(0)}</span>}
      </ActionBar>
    </div>
  )
}
