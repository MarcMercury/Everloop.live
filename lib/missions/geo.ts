import { REGION_MAP_LABELS, type MapLabel } from '@/lib/data/map-labels'
import { WORLD_LOCATIONS } from '@/lib/data/region-locations'
import type { RegionId } from '@/lib/data/regions'
import { EXTRA_PLACES } from './content/places'

export interface Place {
  name: string
  x: number
  z: number
  size: MapLabel['size']
  category: string
}

const CATEGORY_SIZE: Record<string, MapLabel['size']> = {
  Cities: 'city',
  Towns: 'town',
  Villages: 'village',
  Settlements: 'village',
  'Outposts / Forts': 'outpost',
  Outposts: 'outpost',
  Ruins: 'ruin',
  'Ruins / Anomalies': 'ruin',
  'Taverns / Armories': 'tavern',
  Taverns: 'tavern',
}

const cache = new Map<RegionId, Place[]>()

/** Every named location in a region with a map position. */
export function getPlaces(region: RegionId): Place[] {
  const hit = cache.get(region)
  if (hit) return hit
  const directory = WORLD_LOCATIONS.find((r) => r.id === region)
  // Missions' own positions win: its puzzles and discovery graph are tuned to them.
  const labels = [...(EXTRA_PLACES[region] ?? []), ...(REGION_MAP_LABELS[region] ?? [])]
  const places: Place[] = []
  for (const category of directory?.categories ?? []) {
    for (const name of category.items) {
      const label = labels.find((l) => l.name === name)
      if (!label) continue
      places.push({ name, x: label.x, z: label.z, size: label.size ?? CATEGORY_SIZE[category.heading] ?? 'landmark', category: category.heading })
    }
  }
  cache.set(region, places)
  return places
}

export function getPlace(region: RegionId, name: string): Place | undefined {
  return getPlaces(region).find((p) => p.name === name)
}

/** Minutes of travel between two places (map is roughly a long day's walk across). */
export function travelMinutes(a: Place, b: Place): number {
  return Math.max(20, Math.round(Math.hypot(a.x - b.x, a.z - b.z) * 7))
}

/** Places that become visible when you stand somewhere: the nearest few. */
export function neighbors(region: RegionId, name: string, count = 3): string[] {
  const here = getPlace(region, name)
  if (!here) return []
  return getPlaces(region)
    .filter((p) => p.name !== name)
    .sort((a, b) => Math.hypot(a.x - here.x, a.z - here.z) - Math.hypot(b.x - here.x, b.z - here.z))
    .slice(0, count)
    .map((p) => p.name)
}
