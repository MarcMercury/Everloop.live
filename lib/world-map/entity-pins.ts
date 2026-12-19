/**
 * Shared rules for placing canon entities on map charts. Used by the regional
 * locations API and the world map so both agree on region assignment and coords.
 */

export interface MapEntityMeta {
  metadata: Record<string, unknown> | null
  extended_lore: Record<string, unknown> | null
}

/**
 * Region an entity is explicitly assigned to, or null if it should not be
 * pinned (unassigned, hidden from the map, or the region entity itself).
 */
export function entityMapRegion(entity: MapEntityMeta): string | null {
  const meta = entity.metadata
  const lore = entity.extended_lore
  if (meta?.hidden_from_map) return null
  if (meta?.category === 'Region' || lore?.category === 'Region') return null
  if (typeof meta?.region === 'string') return meta.region
  if (typeof lore?.region === 'string') return lore.region
  return null
}

/** Admin-placed % position on the regional chart, or null if never placed. */
export function entityPlacedCoords(entity: MapEntityMeta): { x: number; z: number } | null {
  const meta = entity.metadata
  if (meta?.map_x === undefined || meta?.map_z === undefined) return null
  const x = Number(meta.map_x)
  const z = Number(meta.map_z)
  return Number.isFinite(x) && Number.isFinite(z) ? { x, z } : null
}

/** % position on the regional chart; deterministic fallback when unplaced. */
export function entityMapCoords(entity: MapEntityMeta & { name: string }): { x: number; z: number } {
  return entityPlacedCoords(entity) ?? { x: hashToCoord(entity.name, 0), z: hashToCoord(entity.name, 1) }
}

export function entityImageUrl(entity: MapEntityMeta): string | null {
  return (
    (entity.metadata?.image_url as string | undefined) ??
    (entity.extended_lore?.image_url as string | undefined) ??
    null
  )
}

/** Simple string hash to generate deterministic coordinates in percentage [10, 90] */
function hashToCoord(str: string, seed: number): number {
  let hash = seed * 9973
  for (let i = 0; i < str.length; i++) {
    hash = ((hash << 5) - hash + str.charCodeAt(i)) | 0
  }
  return 10 + ((((hash % 8000) + 8000) % 8000) / 8000) * 80
}
