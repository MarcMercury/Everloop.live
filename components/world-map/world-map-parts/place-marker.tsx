'use client'

import { memo } from 'react'
import { cn } from '@/lib/utils'
import type { WorldPlace } from '@/lib/world-map/places'
import styles from '../world-map.module.css'
import { KIND_STYLE } from './kind-style'
import { OsdOverlay } from './osd-overlay'
import type { WorldViewer } from './use-world-viewer'

interface PlaceMarkerProps {
  api: WorldViewer
  place: WorldPlace & { point: NonNullable<WorldPlace['point']> }
  selected: boolean
  onSelect: (id: string) => void
}

const stop = (e: React.PointerEvent) => e.stopPropagation()

export const PlaceMarker = memo(function PlaceMarker({ api, place, selected, onSelect }: PlaceMarkerProps) {
  const style = KIND_STYLE[place.kind]
  const isLandmark = place.kind === 'landmark'
  const isCanon = place.kind === 'canon'

  return (
    <OsdOverlay
      api={api}
      at={place.point}
      className={cn(styles.place, styles[`tier${place.tier}`], isCanon && styles.canon, selected && styles.selected)}
      data={{ placeId: place.id, tier: place.tier, kind: place.kind, wx: place.point.x, wy: place.point.y }}
    >
      <button
        type="button"
        aria-label={`${place.name} — ${style.label}`}
        aria-pressed={selected}
        onPointerDown={stop}
        onClick={() => onSelect(place.id)}
        className="absolute -translate-x-1/2 -translate-y-1/2 cursor-pointer rounded-full p-1.5 outline-none focus-visible:ring-2 focus-visible:ring-gold"
      >
        {isCanon ? (
          <span
            className="flex items-center justify-center rounded-full border text-[9px] leading-none"
            style={{
              width: style.dot + 6,
              height: style.dot + 6,
              color: style.color,
              borderColor: style.color,
              background: 'rgba(5, 10, 15, 0.85)',
              boxShadow: `0 0 10px ${style.color}70`,
            }}
          >
            ✦
          </span>
        ) : (
          <span
            className={cn('block transition-transform duration-150', isLandmark ? 'rotate-45 rounded-[2px]' : 'rounded-full')}
            style={{
              width: style.dot,
              height: style.dot,
              background: style.color,
              border: '1.5px solid rgba(5, 10, 15, 0.85)',
              boxShadow: `0 0 0 ${selected ? 3 : 0}px ${style.color}60, 0 0 ${style.dot}px ${style.color}90`,
              transform: selected ? 'scale(1.35)' : undefined,
            }}
          />
        )}
      </button>

      <span
        data-label
        className="pointer-events-none absolute left-0 -translate-x-1/2 whitespace-nowrap font-serif font-semibold tracking-wide transition-opacity duration-200"
        style={{
          top: style.dot / 2 + 4,
          fontSize: style.font,
          color: selected ? '#fff6dc' : style.color,
          textShadow: '0 0 4px #000, 0 0 8px rgba(0,0,0,0.9), 0 1px 2px #000',
        }}
      >
        {place.name}
      </span>

      {place.description && (
        <span
          className={cn(
            styles.tooltip,
            'pointer-events-none absolute left-0 w-64 rounded-lg border px-3 py-2 text-left shadow-xl backdrop-blur-xl',
          )}
          style={{
            bottom: style.dot / 2 + 10,
            background: 'linear-gradient(135deg, rgba(10, 20, 25, 0.96), rgba(15, 30, 35, 0.93))',
            borderColor: `${style.color}40`,
          }}
        >
          <span className="block font-serif text-xs font-bold" style={{ color: style.color }}>
            {place.name}
          </span>
          <span className="mt-1 line-clamp-4 block text-[11px] leading-relaxed text-parchment-muted">
            {place.description}
          </span>
        </span>
      )}
    </OsdOverlay>
  )
})
