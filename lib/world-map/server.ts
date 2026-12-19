import 'server-only'

import { createClient } from '@/lib/supabase/server'
import { getAllRegionalStates } from '@/lib/data/world-state'
import { getRegionById, type RegionId } from '@/lib/data/regions'
import { entityImageUrl, entityMapRegion, entityPlacedCoords } from './entity-pins'
import type { LabelOverrides, RegionEntityPin } from './places'

export interface RegionPulse {
  frayIntensity: number
  stabilityIndex: number
  shardsKnown: number
  activeQuests: number
  canonicalStories: number
}

export interface WorldMapData {
  overrides: LabelOverrides
  entities: RegionEntityPin[]
  pulse: Partial<Record<RegionId, RegionPulse>>
}

interface EntityRow {
  id: string
  name: string
  slug: string
  type: string
  description: string | null
  metadata: Record<string, unknown> | null
  extended_lore: Record<string, unknown> | null
}

/**
 * Everything the world map needs from Supabase, in three parallel queries.
 * Each source degrades to empty on error — the imagery and static labels
 * still render.
 */
export async function getWorldMapData(): Promise<WorldMapData> {
  const supabase = await createClient()

  const [overridesRes, entitiesRes, states] = await Promise.all([
    supabase.from('map_label_overrides').select('region_id, label_name, x, z') as unknown as Promise<{
      data: Array<{ region_id: string; label_name: string; x: number; z: number }> | null
      error: { message: string } | null
    }>,
    supabase
      .from('canon_entities')
      .select('id, name, slug, type, description, metadata, extended_lore')
      .eq('status', 'canonical') as unknown as Promise<{ data: EntityRow[] | null; error: { message: string } | null }>,
    getAllRegionalStates().catch(() => []),
  ])

  if (overridesRes.error) console.error('World map: label overrides fetch failed:', overridesRes.error.message)
  if (entitiesRes.error) console.error('World map: canon entities fetch failed:', entitiesRes.error.message)

  const overrides: LabelOverrides = {}
  for (const row of overridesRes.data ?? []) {
    if (!getRegionById(row.region_id)) continue
    const regionId = row.region_id as RegionId
    ;(overrides[regionId] ??= {})[row.label_name] = { x: Number(row.x), z: Number(row.z) }
  }

  const entities: RegionEntityPin[] = []
  for (const row of entitiesRes.data ?? []) {
    const regionId = entityMapRegion(row)
    if (!regionId || !getRegionById(regionId)) continue
    const placed = entityPlacedCoords(row)
    entities.push({
      id: row.id,
      regionId: regionId as RegionId,
      name: row.name,
      slug: row.slug,
      type: row.type,
      description: row.description,
      imageUrl: entityImageUrl(row),
      x: placed?.x ?? null,
      z: placed?.z ?? null,
    })
  }

  const pulse: WorldMapData['pulse'] = {}
  for (const s of states) {
    if (!getRegionById(s.region_id)) continue
    pulse[s.region_id as RegionId] = {
      frayIntensity: s.fray_intensity,
      stabilityIndex: s.stability_index,
      shardsKnown: s.shards_known,
      activeQuests: s.active_quests,
      canonicalStories: s.canonical_stories,
    }
  }

  return { overrides, entities, pulse }
}
