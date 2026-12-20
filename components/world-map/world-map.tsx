'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { REGIONS, getRegionById, type RegionId } from '@/lib/data/regions'
import {
  PLACE_TIER_MIN_ZOOM,
  REGION_FADE,
  REGION_FOCUS_MIN_ZOOM,
  REGION_NAME_MAX_ZOOM,
  getWorldRegion,
  regionFocusRect,
  type WorldPoint,
} from '@/lib/world-map/config'
import { buildWorldPlaces, tierMinZoom, type WorldPlace } from '@/lib/world-map/places'
import type { WorldMapData } from '@/lib/world-map/server'
import styles from './world-map.module.css'
import { regionAt } from './world-map-parts/geometry'
import { KIND_PRIORITY } from './world-map-parts/kind-style'
import { MapControls, type MapLayers } from './world-map-parts/map-controls'
import { MapSearch, type SearchHit } from './world-map-parts/map-search'
import { PlaceCard } from './world-map-parts/place-card'
import { PlaceMarker } from './world-map-parts/place-marker'
import { RegionNames, RegionTerritories } from './world-map-parts/region-layers'
import { useWorldViewer, type WorldViewer } from './world-map-parts/use-world-viewer'

type Selection = { type: 'place'; id: string } | { type: 'region'; id: RegionId } | null
type ChartedPlace = WorldPlace & { point: WorldPoint }

const LOD_CLASSES = [styles.lod1, styles.lod2, styles.lod3, styles.lod4]

function lodFor(zoom: number): number {
  return PLACE_TIER_MIN_ZOOM.filter((z) => zoom >= z).length
}

function detailLabel(zoom: number): string {
  if (zoom < REGION_FADE.start) return 'World'
  return ['Regional charts', 'Cities', 'Towns', 'Villages & ruins', 'Taverns & lanes'][lodFor(zoom)]
}

/**
 * Hide labels that would overlap a higher-priority label (dots stay visible).
 * Runs when the view settles, so it costs nothing mid-animation.
 */
function resolveLabelCollisions(api: WorldViewer, container: HTMLElement) {
  const lod = lodFor(api.zoom())
  const placed: Array<{ x: number; y: number; w: number; h: number }> = []
  const items: Array<{ el: HTMLElement; prio: number; box: { x: number; y: number; w: number; h: number } }> = []
  container.querySelectorAll<HTMLElement>('[data-place-id]').forEach((el) => {
    const selected = el.classList.contains(styles.selected)
    if (!selected && Number(el.dataset.tier) > lod) {
      el.classList.remove(styles.collided)
      return
    }
    const label = el.querySelector<HTMLElement>('[data-label]')
    if (!label || label.offsetParent === null) return
    const p = api.toScreen({ x: Number(el.dataset.wx), y: Number(el.dataset.wy) })
    const w = label.offsetWidth + 6
    const h = label.offsetHeight + 2
    const prio = selected ? -1 : Number(el.dataset.tier) * 10 + (KIND_PRIORITY[el.dataset.kind as keyof typeof KIND_PRIORITY] ?? 9)
    items.push({ el, prio, box: { x: p.x - w / 2, y: p.y + label.offsetTop - 1, w, h } })
  })
  items.sort((a, b) => a.prio - b.prio)
  for (const { el, box } of items) {
    const hit = placed.some((o) => box.x < o.x + o.w && box.x + box.w > o.x && box.y < o.y + o.h && box.y + box.h > o.y)
    el.classList.toggle(styles.collided, hit)
    if (!hit) placed.push(box)
  }
}

export default function WorldMap({ data }: { data: WorldMapData }) {
  const containerRef = useRef<HTMLDivElement>(null)
  const lodKey = useRef('')
  const searchParams = useSearchParams()

  const places = useMemo(() => buildWorldPlaces(data.overrides, data.entities), [data])
  const placeById = useMemo(() => new Map(places.map((p) => [p.id, p])), [places])
  const charted = useMemo(() => places.filter((p): p is ChartedPlace => p.point !== null), [places])

  // Deep links: /map?place=<region:slug> or /map?region=<id>
  const [selection, setSelection] = useState<Selection>(() => {
    const place = searchParams.get('place')
    const region = searchParams.get('region')
    if (place && placeById.has(place)) return { type: 'place', id: place }
    if (region && getRegionById(region)) return { type: 'region', id: region as RegionId }
    return null
  })
  const [layers, setLayers] = useState<MapLayers>({ labels: true, territories: true, canon: true })
  const [focusRegion, setFocusRegion] = useState<RegionId | null>(null)
  const [detail, setDetail] = useState('World')

  const apiRef = useRef<WorldViewer | null>(null)

  const onFrame = useCallback((zoom: number) => {
    const el = containerRef.current
    if (!el) return
    const lod = lodFor(zoom)
    const namesOff = zoom > REGION_NAME_MAX_ZOOM
    const chartsOn = zoom >= REGION_FADE.start
    const key = `${lod}${namesOff}${chartsOn}`
    if (key === lodKey.current) return
    lodKey.current = key
    LOD_CLASSES.forEach((cls, i) => el.classList.toggle(cls, lod > i))
    el.classList.toggle(styles.namesOff, namesOff)
    el.classList.toggle(styles.chartsOn, chartsOn)
  }, [])

  const onSettle = useCallback((zoom: number, center: WorldPoint) => {
    const region = zoom >= REGION_FADE.start ? regionAt(center) : null
    setFocusRegion(region)
    setDetail(detailLabel(zoom))
    const api = apiRef.current
    if (!api || !containerRef.current) return
    if (region) api.raiseRegion(region)
    resolveLabelCollisions(api, containerRef.current)
  }, [])

  const onMapClick = useCallback((point: WorldPoint) => {
    const api = apiRef.current
    const zoom = api?.zoom() ?? 1
    const region = zoom < REGION_FADE.start ? regionAt(point) : null
    setSelection(region ? { type: 'region', id: region } : null)
  }, [])

  const { api, error } = useWorldViewer(containerRef, { onFrame, onSettle, onMapClick })
  useEffect(() => {
    apiRef.current = api
  }, [api])

  // ── Navigation ──────────────────────────────────────────────
  const flyToRegion = useCallback(
    (id: RegionId) => {
      const layer = getWorldRegion(id)
      if (api && layer) api.flyToRect(regionFocusRect(layer), REGION_FOCUS_MIN_ZOOM)
    },
    [api],
  )

  const flyToPlace = useCallback(
    (place: WorldPlace) => {
      if (!api) return
      if (!place.point) return flyToRegion(place.regionId)
      // On phones the place card is a bottom sheet — keep the place in the visible top half.
      const raise = window.matchMedia('(max-width: 639px)').matches ? 0.25 : 0
      api.flyTo(place.point, Math.max(tierMinZoom(place.tier) * 1.25, api.zoom()), raise)
    },
    [api, flyToRegion],
  )

  const selectPlace = useCallback(
    (id: string, fly = false) => {
      const place = placeById.get(id)
      if (!place) return
      setSelection({ type: 'place', id })
      if (fly) flyToPlace(place)
    },
    [placeById, flyToPlace],
  )

  const selectRegion = useCallback(
    (id: RegionId, fly = false) => {
      setSelection({ type: 'region', id })
      if (fly) flyToRegion(id)
    },
    [flyToRegion],
  )

  const onMarkerSelect = useCallback(
    (id: string) => setSelection((s) => (s?.type === 'place' && s.id === id ? null : { type: 'place', id })),
    [],
  )
  const onRegionNameClick = useCallback((id: RegionId) => selectRegion(id, true), [selectRegion])

  const onSearch = useCallback(
    (hit: SearchHit) => (hit.type === 'region' ? selectRegion(hit.id, true) : selectPlace(hit.id, true)),
    [selectPlace, selectRegion],
  )

  // Fly to a deep-linked selection once the viewer is ready.
  const deepLinked = useRef(false)
  useEffect(() => {
    if (!api || deepLinked.current) return
    deepLinked.current = true
    if (selection?.type === 'place') {
      const place = placeById.get(selection.id)
      if (place) flyToPlace(place)
    } else if (selection?.type === 'region') {
      flyToRegion(selection.id)
    }
  }, [api, selection, placeById, flyToPlace, flyToRegion])

  useEffect(() => {
    if (!deepLinked.current) return
    const url = selection ? `?${selection.type}=${encodeURIComponent(selection.id)}` : window.location.pathname
    window.history.replaceState(window.history.state, '', url)
  }, [selection])

  // Re-run the label collision pass when visible labels change.
  useEffect(() => {
    if (api && containerRef.current) resolveLabelCollisions(api, containerRef.current)
  }, [api, selection, layers])

  // ── Selection payload for the card ───────────────────────────
  const card = useMemo(() => {
    if (!selection) return null
    if (selection.type === 'place') {
      const place = placeById.get(selection.id)
      return place ? ({ type: 'place', place } as const) : null
    }
    const region = getRegionById(selection.id)
    if (!region) return null
    return {
      type: 'region',
      region,
      pulse: data.pulse[region.id],
      places: places.filter((p) => p.regionId === region.id),
    } as const
  }, [selection, placeById, places, data.pulse])

  const copyLink = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(window.location.href)
      toast.success('Map link copied')
    } catch {
      toast.error('Could not copy the link')
    }
  }, [])

  const selectedPlaceId = selection?.type === 'place' ? selection.id : null
  const activeRegion = selection?.type === 'region' ? selection.id : null
  const focus = focusRegion ? REGIONS.find((r) => r.id === focusRegion) : null

  return (
    <div
      className={cn(
        styles.root,
        'relative h-[calc(100dvh-60px)] min-h-[420px] w-full overflow-hidden bg-[#030508]',
        !layers.labels && styles.hideLabels,
        !layers.territories && styles.hideTerritories,
        !layers.canon && styles.hideCanon,
      )}
    >
      <div ref={containerRef} className="absolute inset-0" aria-label="Interactive world map of the Everloop" role="application" />

      {api && (
        <>
          <RegionTerritories api={api} activeRegion={activeRegion} />
          <RegionNames api={api} onRegionClick={onRegionNameClick} />
          {charted.map((place) => (
            <PlaceMarker key={place.id} api={api} place={place} selected={place.id === selectedPlaceId} onSelect={onMarkerSelect} />
          ))}
        </>
      )}

      {!api && !error && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div className="animate-pulse text-center">
            <div className="mb-3 text-4xl">🗺️</div>
            <p className="font-serif text-parchment">Charting the Everloop…</p>
          </div>
        </div>
      )}
      {error && (
        <div className="absolute inset-0 flex items-center justify-center p-6">
          <p className="rounded-lg border border-red-400/30 bg-black/70 px-4 py-3 text-sm text-red-200">{error}</p>
        </div>
      )}

      {/* Search + place card */}
      <div className="absolute left-3 right-[64px] top-3 z-20 sm:right-auto sm:w-[380px]">
        <MapSearch places={places} onSelect={onSearch} />
      </div>
      {card && (
        <div className="absolute inset-x-2 bottom-2 z-20 max-h-[55%] sm:inset-x-auto sm:bottom-auto sm:left-3 sm:top-[68px] sm:max-h-[calc(100%-84px)] sm:w-[380px]">
          <PlaceCard
            selection={card}
            onClose={() => setSelection(null)}
            onFocus={() => (card.type === 'region' ? flyToRegion(card.region.id) : flyToPlace(card.place))}
            onCopyLink={copyLink}
            onSelectPlace={(id) => selectPlace(id, true)}
            onSelectRegion={(id) => selectRegion(id, true)}
          />
        </div>
      )}

      {/* Zoom / layers */}
      <div className="absolute right-3 top-3 z-20">
        <MapControls
          layers={layers}
          onLayersChange={setLayers}
          onZoomIn={() => api?.zoomBy(1.8)}
          onZoomOut={() => api?.zoomBy(1 / 1.8)}
          onHome={() => {
            setSelection(null)
            api?.home()
          }}
        />
      </div>

      {/* Where am I */}
      {!card && (
        <div
          className="pointer-events-none absolute bottom-3 left-3 z-10 rounded-lg border border-gold/15 px-3 py-1.5 text-[11px] text-parchment-muted backdrop-blur-xl"
          style={{ background: 'rgba(5, 10, 15, 0.8)' }}
        >
          <span className="text-parchment">The Everloop</span>
          {focus && (
            <>
              {' › '}
              <span style={{ color: focus.color }}>{focus.name}</span>
            </>
          )}
          <span className="mx-1.5 text-gold/40">·</span>
          {detail}
          <span className="ml-2 hidden italic text-parchment-muted/70 md:inline">Scroll or pinch to zoom · drag to pan</span>
        </div>
      )}
    </div>
  )
}
