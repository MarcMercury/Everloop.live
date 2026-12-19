'use client'

import { useState } from 'react'
import { Home, Layers, Minus, Plus } from 'lucide-react'
import { cn } from '@/lib/utils'
import { KIND_ORDER, KIND_STYLE } from './kind-style'

export interface MapLayers {
  labels: boolean
  territories: boolean
  canon: boolean
}

interface MapControlsProps {
  layers: MapLayers
  onLayersChange: (layers: MapLayers) => void
  onZoomIn: () => void
  onZoomOut: () => void
  onHome: () => void
}

const panel = 'rounded-xl border border-gold/25 shadow-lg backdrop-blur-xl'
const panelBg = { background: 'rgba(5, 10, 15, 0.9)' }
const iconBtn =
  'flex h-10 w-10 items-center justify-center text-parchment transition-colors hover:bg-white/5 hover:text-gold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60'

export function MapControls({ layers, onLayersChange, onZoomIn, onZoomOut, onHome }: MapControlsProps) {
  const [showLayers, setShowLayers] = useState(false)

  return (
    <div className="flex flex-col items-end gap-2">
      <div className={cn(panel, 'flex flex-col overflow-hidden')} style={panelBg}>
        <button type="button" className={iconBtn} onClick={onZoomIn} aria-label="Zoom in" title="Zoom in (+)">
          <Plus className="h-4 w-4" />
        </button>
        <div className="mx-2 h-px bg-gold/15" />
        <button type="button" className={iconBtn} onClick={onZoomOut} aria-label="Zoom out" title="Zoom out (−)">
          <Minus className="h-4 w-4" />
        </button>
      </div>
      <button type="button" className={cn(panel, iconBtn)} style={panelBg} onClick={onHome} aria-label="Show the whole world" title="Whole world">
        <Home className="h-4 w-4" />
      </button>
      <div className="relative">
        <button
          type="button"
          className={cn(panel, iconBtn, showLayers && 'text-gold')}
          style={panelBg}
          onClick={() => setShowLayers((s) => !s)}
          aria-expanded={showLayers}
          aria-label="Map layers"
          title="Layers & legend"
        >
          <Layers className="h-4 w-4" />
        </button>
        {showLayers && (
          <div className={cn(panel, 'absolute right-12 top-0 w-56 p-3')} style={panelBg}>
            <h4 className="mb-2 font-serif text-xs uppercase tracking-wider text-parchment">Layers</h4>
            {(
              [
                ['labels', 'Place names'],
                ['territories', 'Region borders'],
                ['canon', 'Community canon pins'],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="flex cursor-pointer items-center gap-2 py-1 text-xs text-parchment-muted hover:text-parchment">
                <input
                  type="checkbox"
                  checked={layers[key]}
                  onChange={(e) => onLayersChange({ ...layers, [key]: e.target.checked })}
                  className="accent-[#d4a84b]"
                />
                {label}
              </label>
            ))}
            <h4 className="mb-1.5 mt-3 border-t border-gold/10 pt-2 font-serif text-xs uppercase tracking-wider text-parchment">
              Legend
            </h4>
            <ul className="space-y-1">
              {KIND_ORDER.map((k) => (
                <li key={k} className="flex items-center gap-2 text-[11px] text-parchment-muted">
                  <span
                    className={cn('inline-block', k === 'landmark' ? 'rotate-45 rounded-[1px]' : 'rounded-full')}
                    style={{ width: 8, height: 8, background: KIND_STYLE[k].color }}
                  />
                  {KIND_STYLE[k].label}
                </li>
              ))}
            </ul>
            <p className="mt-3 border-t border-gold/10 pt-2 text-[10px] italic leading-snug text-parchment-muted/80">
              Zoom in to reveal regional charts, then towns, villages and taverns.
            </p>
          </div>
        )}
      </div>
    </div>
  )
}
