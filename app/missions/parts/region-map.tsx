'use client'

import { useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type WheelEvent } from 'react'
import { Castle, Crosshair, Footprints, Home, Landmark, Minus, Mountain, Plus, Tent, Beer, Building2 } from 'lucide-react'
import type { MissionView, PlaceView } from '@/lib/missions/view'

type RegionView = MissionView['region']

const PHASE_TINT: Record<string, string> = {
  dawn: 'rgba(255, 170, 150, 0.14)',
  day: 'rgba(0, 0, 0, 0)',
  dusk: 'rgba(255, 130, 50, 0.22)',
  night: 'rgba(8, 16, 52, 0.5)',
}

const ICONS = { city: Building2, town: Home, village: Tent, outpost: Castle, ruin: Landmark, tavern: Beer, landmark: Mountain } as const

function hours(minutes: number) {
  return minutes < 60 ? `${minutes} min` : `${(minutes / 60).toFixed(1)} h`
}

export function RegionMap({
  region,
  portrait,
  busy,
  onTravel,
}: {
  region: RegionView
  portrait: string | null
  busy: boolean
  onTravel: (place: string) => void
}) {
  const here = region.places.find((p) => p.current)
  const [zoom, setZoom] = useState(1.8)
  const [pan, setPan] = useState(() => ({ x: here ? 50 - here.x : 0, y: here ? 50 - here.z : 0 }))
  const [selected, setSelected] = useState<string | null>(null)
  const drag = useRef<{ x: number; y: number; px: number; py: number; moved: boolean } | null>(null)
  const box = useRef<HTMLDivElement>(null)
  const discovered = useMemo(() => region.places.filter((p) => p.discovered), [region.places])
  const target = discovered.find((p) => p.name === selected) ?? null

  const clampZoom = (z: number) => Math.min(4, Math.max(1, z))
  const center = () => {
    setZoom(1.8)
    if (here) setPan({ x: 50 - here.x, y: 50 - here.z })
  }
  const onWheel = (e: WheelEvent) => setZoom((z) => clampZoom(z * (e.deltaY < 0 ? 1.12 : 0.89)))
  const onDown = (e: ReactPointerEvent) => {
    drag.current = { x: e.clientX, y: e.clientY, px: pan.x, py: pan.y, moved: false }
  }
  const onMove = (e: ReactPointerEvent) => {
    const d = drag.current
    const rect = box.current?.getBoundingClientRect()
    if (!d || !rect) return
    const dx = ((e.clientX - d.x) / rect.width) * 100
    const dy = ((e.clientY - d.y) / rect.height) * 100
    if (Math.abs(dx) + Math.abs(dy) > 0.6) d.moved = true
    setPan({ x: d.px + dx / zoom, y: d.py + dy / zoom })
  }
  const onUp = () => {
    drag.current = null
  }

  const pick = (p: PlaceView) => {
    if (drag.current?.moved) return
    setSelected(p.current ? null : p.name)
  }

  return (
    <div className="relative overflow-hidden rounded-xl border border-gold/20 bg-teal-deep">
      <div
        ref={box}
        className="relative aspect-[4/3] w-full cursor-grab touch-none select-none active:cursor-grabbing"
        onWheel={onWheel}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerLeave={onUp}
        aria-label={`Map of ${region.name}`}
        role="application"
      >
        <div
          className="absolute inset-0 transition-transform duration-300 ease-out"
          style={{ transform: `scale(${zoom}) translate(${pan.x}%, ${pan.y}%)` }}
        >
          {region.mapImage ? (
            // eslint-disable-next-line @next/next/no-img-element -- remote Storage map, transformed with CSS
            <img src={region.mapImage} alt="" draggable={false} className="absolute inset-0 h-full w-full object-cover" />
          ) : (
            <div className="absolute inset-0" style={{ background: `radial-gradient(circle at 50% 40%, ${region.color}55, #0d1f1f 70%)` }} />
          )}
          <div className="pointer-events-none absolute inset-0 transition-colors duration-1000" style={{ background: PHASE_TINT[region.clock.phase] }} />
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
            <defs>
              <filter id="fog-blur">
                <feGaussianBlur stdDeviation="3" />
              </filter>
              <mask id="fog-mask">
                <rect width="100" height="100" fill="white" />
                <g filter="url(#fog-blur)">
                  {discovered.map((p) => (
                    <circle key={p.name} cx={p.x} cy={p.z} r={p.current ? 13 : 9} fill="black" />
                  ))}
                </g>
              </mask>
            </defs>
            <rect width="100" height="100" fill="rgba(6, 18, 18, 0.78)" mask="url(#fog-mask)" />
            {here && target && (
              <line x1={here.x} y1={here.z} x2={target.x} y2={target.z} stroke="#f2cc86" strokeWidth={0.35} strokeDasharray="1 0.8" vectorEffect="non-scaling-stroke" />
            )}
          </svg>
          {discovered.map((p) => {
            const Icon = ICONS[p.size as keyof typeof ICONS] ?? Mountain
            return (
              <button
                key={p.name}
                type="button"
                onClick={() => pick(p)}
                className="group absolute z-10 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center"
                style={{ left: `${p.x}%`, top: `${p.z}%`, transform: `translate(-50%, -50%) scale(${1 / zoom})` }}
                aria-label={`${p.name}${p.missions ? `, ${p.missions} open missions` : ''}`}
              >
                <span
                  className={`relative flex h-8 w-8 items-center justify-center rounded-full border shadow-lg transition ${
                    selected === p.name ? 'border-gold bg-gold text-teal-deep' : 'border-gold/50 bg-teal-deep/90 text-gold group-hover:bg-gold/20'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {p.missions > 0 && (
                    <span className="absolute -right-1.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-gold px-1 text-[10px] font-bold text-teal-deep">
                      {p.missions}
                    </span>
                  )}
                </span>
                <span className="mt-1 whitespace-nowrap rounded bg-teal-deep/85 px-1.5 py-0.5 text-[11px] text-parchment">{p.name}</span>
              </button>
            )
          })}
          {here && (
            <div
              className="pointer-events-none absolute z-20 transition-all duration-1000 ease-in-out"
              style={{ left: `${here.x}%`, top: `${here.z}%`, transform: `translate(-50%, -115%) scale(${1 / zoom})` }}
            >
              <span className="absolute inset-0 animate-ping rounded-full bg-gold/30" />
              {portrait ? (
                // eslint-disable-next-line @next/next/no-img-element -- generated portrait from Storage
                <img src={portrait} alt="You" className="relative h-11 w-11 rounded-full border-2 border-gold object-cover shadow-xl" />
              ) : (
                <span className="relative flex h-11 w-11 items-center justify-center rounded-full border-2 border-gold bg-teal-mid text-gold shadow-xl">
                  <Footprints className="h-5 w-5" />
                </span>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="absolute right-3 top-3 z-30 flex flex-col gap-1">
        {[
          { icon: Plus, label: 'Zoom in', on: () => setZoom((z) => clampZoom(z * 1.25)) },
          { icon: Minus, label: 'Zoom out', on: () => setZoom((z) => clampZoom(z / 1.25)) },
          { icon: Crosshair, label: 'Center on traveler', on: center },
        ].map(({ icon: Icon, label, on }) => (
          <button key={label} type="button" onClick={on} aria-label={label} className="rounded-md border border-gold/30 bg-teal-deep/90 p-2 text-gold hover:bg-gold/10">
            <Icon className="h-4 w-4" />
          </button>
        ))}
      </div>

      {target && (
        <div className="absolute inset-x-3 bottom-3 z-30 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-gold/30 bg-teal-deep/95 p-3 shadow-2xl">
          <div>
            <p className="font-serif text-lg text-parchment">{target.name}</p>
            <p className="text-xs text-parchment-muted">
              {hours(target.minutes)} on foot{region.clock.phase === 'night' ? ' · slower and dangerous at night' : ''}
              {target.missions ? ` · ${target.missions} open ${target.missions === 1 ? 'mission' : 'missions'}` : ''}
            </p>
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={() => setSelected(null)} className="rounded-md px-3 py-2 text-sm text-parchment-muted hover:text-parchment">
              Stay
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                onTravel(target.name)
                setSelected(null)
                setPan({ x: 50 - target.x, y: 50 - target.z })
              }}
              className="rounded-md bg-gold px-4 py-2 text-sm font-semibold text-teal-deep hover:bg-gold-400 disabled:opacity-50"
            >
              Travel
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
