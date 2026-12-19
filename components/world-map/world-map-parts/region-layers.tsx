'use client'

import { REGIONS, type RegionId } from '@/lib/data/regions'
import { WORLD_REGIONS, WORLD_SIZE } from '@/lib/world-map/config'
import styles from '../world-map.module.css'
import { OsdOverlay } from './osd-overlay'
import type { WorldViewer } from './use-world-viewer'

const stop = (e: React.PointerEvent) => e.stopPropagation()

interface RegionLayerProps {
  api: WorldViewer
  activeRegion: RegionId | null
  onRegionClick: (id: RegionId) => void
}

/** World-scale region names (fade out once the regional charts take over). */
export function RegionNames({ api, onRegionClick }: Omit<RegionLayerProps, 'activeRegion'>) {
  return (
    <>
      {WORLD_REGIONS.map((layer) => {
        const region = REGIONS.find((r) => r.id === layer.id)
        if (!region) return null
        return (
          <OsdOverlay key={layer.id} api={api} at={layer.labelAt} className={styles.regionName} data={{ regionId: layer.id }}>
            <button
              type="button"
              onPointerDown={stop}
              onClick={() => onRegionClick(layer.id)}
              className="group absolute -translate-x-1/2 -translate-y-1/2 cursor-pointer whitespace-nowrap text-center outline-none"
            >
              <span
                className="block font-serif text-lg font-semibold tracking-[0.08em] text-parchment transition-colors group-hover:text-gold group-focus-visible:text-gold sm:text-2xl"
                style={{ textShadow: '0 0 6px #000, 0 0 16px rgba(0,0,0,0.85), 0 2px 3px #000' }}
              >
                {region.name}
              </span>
              <span
                className="block text-[10px] uppercase tracking-[0.25em] text-parchment/80 sm:text-[11px]"
                style={{ textShadow: '0 0 6px #000, 0 1px 2px #000' }}
              >
                {region.sub}
              </span>
            </button>
          </OsdOverlay>
        )
      })}
    </>
  )
}

/** Hoverable territory outlines; clicks are resolved by the viewer's hit test. */
export function RegionTerritories({ api, activeRegion }: Omit<RegionLayerProps, 'onRegionClick'>) {
  return (
    <OsdOverlay api={api} rect={{ x: 0, y: 0, ...WORLD_SIZE }} className={styles.territories}>
      <svg
        viewBox={`0 0 ${WORLD_SIZE.width} ${WORLD_SIZE.height}`}
        preserveAspectRatio="none"
        className="absolute inset-0 h-full w-full"
        style={{ pointerEvents: 'none' }}
        aria-hidden
      >
        {WORLD_REGIONS.map((layer) => {
          const color = REGIONS.find((r) => r.id === layer.id)?.color ?? '#d4a84b'
          return (
            <polygon
              key={layer.id}
              points={layer.territory.map((p) => `${p.x},${p.y}`).join(' ')}
              data-active={activeRegion === layer.id}
              style={{ ['--territory-color' as string]: color, pointerEvents: 'visiblePainted' }}
            />
          )
        })}
      </svg>
    </OsdOverlay>
  )
}
