import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getRegionById } from '@/lib/data/regions'
import { entityImageUrl, entityMapCoords, entityMapRegion } from '@/lib/world-map/entity-pins'

export const dynamic = 'force-dynamic'

interface CanonEntityRow {
  id: string
  name: string
  slug: string
  type: string
  description: string | null
  stability_rating: number
  tags: string[]
  metadata: Record<string, unknown> | null
  extended_lore: Record<string, unknown> | null
  created_at: string
}

/**
 * GET /api/map/regions/[regionId]/locations
 * Returns canonical entities assigned to a specific region.
 * Entities are matched by metadata.region or by tag matching the region id.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ regionId: string }> }
) {
  const { regionId } = await params
  const region = getRegionById(regionId)

  if (!region) {
    return NextResponse.json({ error: 'Region not found' }, { status: 404 })
  }

  const supabase = await createClient()

  const { data, error } = await supabase
    .from('canon_entities')
    .select(`
      id,
      name,
      slug,
      type,
      description,
      stability_rating,
      tags,
      metadata,
      extended_lore,
      created_at
    `)
    .eq('status', 'canonical')
    .order('name', { ascending: true })

  if (error) {
    console.error('Region locations fetch error:', error)
    return NextResponse.json({ error: 'Failed to fetch locations' }, { status: 500 })
  }

  const rows = (data ?? []) as unknown as CanonEntityRow[]

  // Only explicit region assignments are pinned (tag/description fallback caused ghost pins).
  const filtered = rows.filter((entity) => entityMapRegion(entity) === regionId)

  const locations = filtered.map((entity) => {
    const { x, z } = entityMapCoords(entity)
    return {
      id: entity.id,
      name: entity.name,
      slug: entity.slug,
      type: entity.type,
      description: entity.description,
      stability: entity.stability_rating,
      tags: entity.tags,
      imageUrl: entityImageUrl(entity),
      x,
      z,
      createdAt: entity.created_at,
    }
  })

  return NextResponse.json({ locations, region: { id: region.id, name: region.name } })
}
