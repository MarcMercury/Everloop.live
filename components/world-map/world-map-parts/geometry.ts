import {
  REGION_FADE,
  WORLD_REGIONS,
  WORLD_SIZE,
  type WorldPoint,
  type WorldRect,
} from '@/lib/world-map/config'
import type { RegionId } from '@/lib/data/regions'
import { pointInPolygon } from '@/lib/world-map/geometry'

/** OSD viewport units: the world image spans x ∈ [0, 1]. */
export const toViewport = (v: number) => v / WORLD_SIZE.width
export const fromViewport = (v: number) => v * WORLD_SIZE.width

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)))
  return t * t * (3 - 2 * t)
}

/** Opacity of the regional charts at a given viewer zoom. */
export function regionChartOpacity(zoom: number): number {
  return smoothstep(REGION_FADE.start, REGION_FADE.end, zoom)
}

export function regionAt(p: WorldPoint): RegionId | null {
  return WORLD_REGIONS.find((r) => pointInPolygon(p, r.territory))?.id ?? null
}

export function territoryBounds(points: WorldPoint[]): WorldRect {
  const xs = points.map((p) => p.x)
  const ys = points.map((p) => p.y)
  const x = Math.min(...xs)
  const y = Math.min(...ys)
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y }
}
