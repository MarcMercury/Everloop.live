// ═══════════════════════════════════════════════════════════════
// WORLD MAP CONFIG — shared by the deep-zoom viewer (components/world-map)
// and the tile pipeline (scripts/build-world-map.mjs).
//
// Keep this file free of path aliases and runtime imports: the Node pipeline
// imports it directly via native TypeScript type-stripping.
//
// Coordinates are WORLD PIXELS of the base world image (2528 × 1684).
// ═══════════════════════════════════════════════════════════════

import type { RegionId } from '../data/regions'

/** Bump when re-running the tile pipeline so browsers/CDN fetch fresh tiles. */
export const WORLD_MAP_TILE_VERSION = 'v2'

/** Storage prefix (inside the public `site-assets` bucket) for DZI tile pyramids. */
export const WORLD_MAP_TILE_PREFIX = `map-tiles/${WORLD_MAP_TILE_VERSION}`

export const WORLD_SIZE = { width: 2528, height: 1684 } as const

/** Source (pre-upscale) world image key in `site-assets`. */
export const WORLD_SOURCE = '/everloop-map-base.png'

/** Native size of every regional chart image (label x/z percentages refer to this frame). */
export const REGION_IMAGE_SIZE = { width: 2816, height: 1536 } as const
export const REGION_IMAGE_ASPECT = REGION_IMAGE_SIZE.width / REGION_IMAGE_SIZE.height

export type WorldPoint = { x: number; y: number }
export type WorldRect = { x: number; y: number; width: number; height: number }

/**
 * Edge fade baked into a regional chart before tiling (fractions of the image
 * size). Applied on top of the territory clip so chart borders never show.
 */
export interface RegionMask {
  top: number
  bottom: number
  left: number
  right: number
}

export interface WorldRegionLayer {
  id: RegionId
  /** Regional chart source key in `site-assets`. */
  source: string
  /** Where the regional chart sits on the world (top-left + width; height follows the image aspect). */
  overlay: { x: number; y: number; width: number }
  /** Territory outline on the world map. The chart is clipped to it; also drives hover/click and region focus. */
  territory: WorldPoint[]
  /** Anchor for the region's world-level name label. */
  labelAt: WorldPoint
  mask: RegionMask
}

/** How far (world px) a regional chart's soft edge extends past its territory border. */
export const TERRITORY_FEATHER = 22

const DEFAULT_MASK: RegionMask = { top: 0.22, bottom: 0.08, left: 0.07, right: 0.07 }

export const WORLD_REGIONS: WorldRegionLayer[] = [
  {
    id: 'deyune',
    source: '/Maps/deyune-steps.png',
    overlay: { x: 0, y: 90, width: 900 },
    territory: [
      { x: 0, y: 190 }, { x: 450, y: 140 }, { x: 900, y: 150 }, { x: 960, y: 280 },
      { x: 830, y: 420 }, { x: 700, y: 480 }, { x: 500, y: 500 }, { x: 250, y: 520 }, { x: 0, y: 540 },
    ],
    labelAt: { x: 470, y: 400 },
    mask: DEFAULT_MASK,
  },
  {
    id: 'ashen',
    source: '/Maps/ashen-spine.png',
    overlay: { x: 600, y: 180, width: 1000 },
    territory: [
      { x: 830, y: 420 }, { x: 960, y: 280 }, { x: 1050, y: 230 }, { x: 1250, y: 220 }, { x: 1450, y: 250 },
      { x: 1560, y: 330 }, { x: 1520, y: 480 }, { x: 1400, y: 560 }, { x: 1250, y: 600 }, { x: 1100, y: 640 },
      { x: 950, y: 640 }, { x: 800, y: 620 }, { x: 600, y: 560 }, { x: 500, y: 500 }, { x: 700, y: 480 },
    ],
    labelAt: { x: 1100, y: 470 },
    mask: DEFAULT_MASK,
  },
  {
    id: 'luminous',
    source: '/Maps/luminous-expanse.png',
    overlay: { x: 1480, y: 100, width: 820 },
    territory: [
      { x: 1500, y: 120 }, { x: 2150, y: 110 }, { x: 2210, y: 330 }, { x: 2240, y: 430 }, { x: 2090, y: 510 },
      { x: 1900, y: 560 },
      { x: 1700, y: 620 }, { x: 1560, y: 640 }, { x: 1500, y: 560 }, { x: 1560, y: 330 },
    ],
    labelAt: { x: 1880, y: 410 },
    mask: DEFAULT_MASK,
  },
  {
    id: 'varnhalt',
    source: '/Maps/varnhalt-frontier.png',
    overlay: { x: 60, y: 520, width: 820 },
    territory: [
      { x: 100, y: 560 }, { x: 500, y: 500 }, { x: 600, y: 560 }, { x: 800, y: 620 }, { x: 950, y: 640 },
      { x: 900, y: 780 }, { x: 850, y: 900 }, { x: 800, y: 960 }, { x: 650, y: 970 }, { x: 500, y: 990 },
      { x: 300, y: 950 }, { x: 150, y: 880 }, { x: 100, y: 750 },
    ],
    labelAt: { x: 550, y: 740 },
    mask: DEFAULT_MASK,
  },
  {
    id: 'bellroot',
    source: '/Maps/bellroot-vale.png',
    overlay: { x: 830, y: 560, width: 900 },
    territory: [
      { x: 950, y: 640 }, { x: 1100, y: 640 }, { x: 1250, y: 600 }, { x: 1400, y: 560 }, { x: 1500, y: 560 },
      { x: 1560, y: 640 }, { x: 1600, y: 780 }, { x: 1650, y: 900 }, { x: 1500, y: 1000 }, { x: 1300, y: 1020 },
      { x: 1100, y: 1000 }, { x: 950, y: 980 }, { x: 850, y: 900 }, { x: 900, y: 780 },
    ],
    labelAt: { x: 1300, y: 790 },
    mask: DEFAULT_MASK,
  },
  {
    id: 'glass',
    source: '/Maps/glass-expanse.png',
    overlay: { x: 1640, y: 600, width: 860 },
    territory: [
      { x: 1560, y: 640 }, { x: 1700, y: 620 }, { x: 1900, y: 560 }, { x: 2000, y: 680 }, { x: 2200, y: 700 },
      { x: 2528, y: 680 }, { x: 2528, y: 1300 }, { x: 2300, y: 1200 }, { x: 2100, y: 1100 }, { x: 1950, y: 1000 },
      { x: 1800, y: 960 }, { x: 1650, y: 900 }, { x: 1600, y: 780 },
    ],
    labelAt: { x: 1960, y: 835 },
    mask: DEFAULT_MASK,
  },
  {
    id: 'virelay',
    source: '/Maps/virelay-coastlands.png',
    overlay: { x: 120, y: 890, width: 780 },
    territory: [
      { x: 150, y: 880 }, { x: 300, y: 950 }, { x: 500, y: 990 }, { x: 650, y: 970 }, { x: 800, y: 960 },
      { x: 900, y: 1050 }, { x: 880, y: 1150 }, { x: 700, y: 1200 }, { x: 500, y: 1260 }, { x: 350, y: 1250 },
      { x: 250, y: 1150 }, { x: 200, y: 1000 },
    ],
    labelAt: { x: 600, y: 1005 },
    mask: DEFAULT_MASK,
  },
  {
    id: 'drowned',
    source: '/Maps/drowned-reach.png',
    overlay: { x: 1060, y: 960, width: 1000 },
    territory: [
      { x: 950, y: 980 }, { x: 1100, y: 1000 }, { x: 1300, y: 1020 }, { x: 1500, y: 1000 }, { x: 1650, y: 900 },
      { x: 1800, y: 960 }, { x: 1950, y: 1000 }, { x: 2050, y: 1100 }, { x: 2150, y: 1300 }, { x: 2200, y: 1500 },
      { x: 1900, y: 1580 }, { x: 1500, y: 1620 }, { x: 1200, y: 1450 }, { x: 1100, y: 1300 }, { x: 1000, y: 1150 },
    ],
    labelAt: { x: 1590, y: 1125 },
    mask: DEFAULT_MASK,
  },
]

export function getWorldRegion(id: string): WorldRegionLayer | undefined {
  return WORLD_REGIONS.find((r) => r.id === id)
}

export function regionOverlayRect(layer: WorldRegionLayer): WorldRect {
  return {
    x: layer.overlay.x,
    y: layer.overlay.y,
    width: layer.overlay.width,
    height: layer.overlay.width / REGION_IMAGE_ASPECT,
  }
}

// ─── Level of detail ───────────────────────────────────────────
// Viewer zoom 1 = the whole world fits the viewport width. Every threshold is
// at or below the zoom of a region focus (see regionFocusZoom), so opening a
// region shows ALL of its places; zooming further only spreads them out.

/** Regional charts crossfade in between these zoom levels. */
export const REGION_FADE = { start: 1.5, end: 2.2 } as const

/** World-level region names fade out as regional charts take over. */
export const REGION_NAME_MAX_ZOOM = 2.1

/** Place tiers appear once the viewer zoom reaches the threshold. */
export const PLACE_TIER_MIN_ZOOM = [
  1.5, // tier 1 — cities, key landmarks
  1.75, // tier 2 — towns, landmarks, canon locations
  2.0, // tier 3 — villages, settlements, outposts, ruins
  2.2, // tier 4 — taverns, armories
] as const

export const MAP_ZOOM_LIMITS = { min: 0.9, max: 18 } as const

/** Padding (fraction of size) around a territory when focusing a region. */
const FOCUS_PADDING = 0.06

/** World rect framed when a region is focused: its territory bounds plus padding. */
export function regionFocusRect(layer: WorldRegionLayer): WorldRect {
  const xs = layer.territory.map((p) => p.x)
  const ys = layer.territory.map((p) => p.y)
  const x = Math.min(...xs)
  const y = Math.min(...ys)
  const width = Math.max(...xs) - x
  const height = Math.max(...ys) - y
  return {
    x: x - width * FOCUS_PADDING,
    y: y - height * FOCUS_PADDING,
    width: width * (1 + 2 * FOCUS_PADDING),
    height: height * (1 + 2 * FOCUS_PADDING),
  }
}

/** Viewer zoom after fitting `rect` into a container of the given height/width ratio. */
export function fitZoom(rect: WorldRect, containerAspect: number): number {
  return Math.min(WORLD_SIZE.width / rect.width, (containerAspect * WORLD_SIZE.width) / rect.height)
}

/**
 * Focusing a region never stops short of this zoom, so every place tier is
 * drawn. Tall regions on wide screens are centred and can be panned.
 */
export const REGION_FOCUS_MIN_ZOOM = 2.3

/** Zoom used when a region is focused in a container of the given height/width ratio. */
export function regionFocusZoom(layer: WorldRegionLayer, containerAspect: number): number {
  return Math.max(fitZoom(regionFocusRect(layer), containerAspect), REGION_FOCUS_MIN_ZOOM)
}
