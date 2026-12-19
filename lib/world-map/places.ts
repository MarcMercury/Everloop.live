// ═══════════════════════════════════════════════════════════════
// WORLD MAP PLACES — one searchable list of everything on /map.
// Merges static regional-chart labels (+ admin Map Maker overrides),
// canon entities pinned to regions, and the regional location directory
// (names that are known but not yet charted). Pure — no I/O.
// ═══════════════════════════════════════════════════════════════

import type { RegionId } from '../data/regions'
import { REGION_MAP_LABELS, type MapLabel } from '../data/map-labels'
import { WORLD_LOCATIONS } from '../data/region-locations'
import { LOCATION_DESCRIPTIONS } from '../data/location-descriptions'
import {
  PLACE_TIER_MIN_ZOOM,
  WORLD_REGIONS,
  getWorldRegion,
  regionOverlayRect,
  type WorldPoint,
} from './config'
import { clampIntoPolygon } from './geometry'

export type PlaceKind = MapLabel['size'] | 'canon'
export type PlaceTier = 1 | 2 | 3 | 4

export interface PlaceEntity {
  id: string
  slug: string
  type: string
  imageUrl: string | null
}

export interface WorldPlace {
  /** Stable id: `<regionId>:<slug>` */
  id: string
  name: string
  regionId: RegionId
  kind: PlaceKind
  /** Directory heading the place is listed under (e.g. "Cities"), if any. */
  category: string | null
  tier: PlaceTier
  /** World-pixel position, or null when the place is known but not yet charted. */
  point: WorldPoint | null
  description: string | null
  entity: PlaceEntity | null
}

/** Admin Map Maker overrides: regionId → label name → % position on the regional chart. */
export type LabelOverrides = Partial<Record<RegionId, Record<string, { x: number; z: number }>>>

/**
 * Canon entity assigned to a region. x/z are % of the regional chart (like
 * map labels), or null when never placed — those stay searchable but uncharted.
 */
export interface RegionEntityPin {
  id: string
  regionId: RegionId
  name: string
  slug: string
  type: string
  description: string | null
  imageUrl: string | null
  x: number | null
  z: number | null
}

export const PLACE_TIER_BY_KIND: Record<PlaceKind, PlaceTier> = {
  city: 1,
  landmark: 1,
  town: 2,
  canon: 2,
  village: 3,
  outpost: 3,
  ruin: 3,
  tavern: 4,
}

export function slugify(name: string): string {
  return name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
}

export function placeId(regionId: RegionId, name: string): string {
  return `${regionId}:${slugify(name)}`
}

/** Convert a % position on a regional chart into world pixels. */
export function regionPercentToWorld(regionId: RegionId, x: number, z: number): WorldPoint | null {
  const layer = getWorldRegion(regionId)
  if (!layer) return null
  const rect = regionOverlayRect(layer)
  return { x: rect.x + (x / 100) * rect.width, y: rect.y + (z / 100) * rect.height }
}

/**
 * World position for a regional-chart % position, kept inside the region's
 * territory. Neighbouring charts overlap and disagree near borders; since the
 * world map clips each chart to its territory, a label just past the border
 * is nudged back so it sits on its own region's imagery. Regional pages keep
 * the raw position.
 */
export function placeOnWorld(regionId: RegionId, x: number, z: number): WorldPoint | null {
  const p = regionPercentToWorld(regionId, x, z)
  const layer = getWorldRegion(regionId)
  return p && layer ? clampIntoPolygon(p, layer.territory) : p
}

/** Minimum viewer zoom at which a place tier is drawn. */
export function tierMinZoom(tier: PlaceTier): number {
  return PLACE_TIER_MIN_ZOOM[tier - 1]
}

export function kindFromHeading(heading: string): MapLabel['size'] {
  const h = heading.toLowerCase()
  if (h.includes('cit')) return 'city'
  if (h.includes('town')) return 'town'
  if (h.includes('outpost') || h.includes('fort')) return 'outpost'
  if (h.includes('ruin') || h.includes('anomal')) return 'ruin'
  if (h.includes('tavern') || h.includes('armor')) return 'tavern'
  if (h.includes('key') || h.includes('landmark') || h.includes('feature')) return 'landmark'
  return 'village'
}

export function buildWorldPlaces(
  overrides: LabelOverrides = {},
  entities: RegionEntityPin[] = [],
): WorldPlace[] {
  const places = new Map<string, WorldPlace>()
  const categoryOf = new Map<string, string>()
  for (const dir of WORLD_LOCATIONS) {
    for (const cat of dir.categories) {
      for (const item of cat.items) categoryOf.set(placeId(dir.id, item), cat.heading)
    }
  }

  // 1. Charted labels from the regional maps (with admin position overrides).
  for (const layer of WORLD_REGIONS) {
    const regionOverrides = overrides[layer.id] ?? {}
    for (const label of REGION_MAP_LABELS[layer.id] ?? []) {
      const pos = regionOverrides[label.name] ?? { x: label.x, z: label.z }
      const id = placeId(layer.id, label.name)
      places.set(id, {
        id,
        name: label.name,
        regionId: layer.id,
        kind: label.size,
        category: categoryOf.get(id) ?? null,
        tier: PLACE_TIER_BY_KIND[label.size],
        point: placeOnWorld(layer.id, pos.x, pos.z),
        description: LOCATION_DESCRIPTIONS[label.name] ?? null,
        entity: null,
      })
    }
  }

  // 2. Canon entities: enrich a matching label, otherwise become their own pin.
  for (const e of entities) {
    const id = placeId(e.regionId, e.name)
    const entity: PlaceEntity = { id: e.id, slug: e.slug, type: e.type, imageUrl: e.imageUrl }
    const existing = places.get(id)
    if (existing) {
      existing.entity = entity
      existing.description ??= e.description
      continue
    }
    places.set(id, {
      id,
      name: e.name,
      regionId: e.regionId,
      kind: 'canon',
      category: categoryOf.get(id) ?? null,
      // Canon places surface with towns; characters, artifacts, etc. wait for closer zoom.
      tier: e.type === 'location' ? PLACE_TIER_BY_KIND.canon : 3,
      point: e.x !== null && e.z !== null ? placeOnWorld(e.regionId, e.x, e.z) : null,
      description: e.description ?? LOCATION_DESCRIPTIONS[e.name] ?? null,
      entity,
    })
  }

  // 3. Known-but-uncharted names from the regional directory (searchable, not drawn).
  for (const dir of WORLD_LOCATIONS) {
    for (const cat of dir.categories) {
      for (const item of cat.items) {
        const id = placeId(dir.id, item)
        if (places.has(id)) continue
        const kind = kindFromHeading(cat.heading)
        places.set(id, {
          id,
          name: item,
          regionId: dir.id,
          kind,
          category: cat.heading,
          tier: PLACE_TIER_BY_KIND[kind],
          point: null,
          description: LOCATION_DESCRIPTIONS[item] ?? null,
          entity: null,
        })
      }
    }
  }

  return [...places.values()]
}

function normalize(s: string): string {
  return s
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/['’]/g, '')
}

/** 0 = no match; higher is better. */
export function matchScore(name: string, query: string): number {
  const n = normalize(name)
  const q = normalize(query).trim()
  if (!q) return 0
  if (n === q) return 100
  const bare = n.replace(/^the /, '')
  if (bare === q || bare.startsWith(`${q} `)) return 90
  if (n.startsWith(q) || bare.startsWith(q)) return 80
  if (n.split(/[^a-z0-9]+/).some((w) => w.startsWith(q))) return 60
  if (n.includes(q)) return 40
  return 0
}

export function searchPlaces(places: WorldPlace[], query: string, limit = 8): WorldPlace[] {
  return places
    .map((p) => ({ p, score: matchScore(p.name, query) + (p.point ? 5 : 0) + (5 - p.tier) }))
    .filter((r) => r.score > 10)
    .sort((a, b) => b.score - a.score || a.p.name.localeCompare(b.p.name))
    .slice(0, limit)
    .map((r) => r.p)
}
