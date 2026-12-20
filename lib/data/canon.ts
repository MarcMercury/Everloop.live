import { unstable_cache } from 'next/cache'
import { createClient, createPublicClient } from '@/lib/supabase/server'
import type { CanonEntity, CanonEntityType, CanonStatus } from '@/types/database'

/** Cache tag for public canon reads. Writers that change canon should call `revalidateTag(CANON_TAG, { expire: 0 })`. */
export const CANON_TAG = 'canon'
/** Writers outside the admin actions (lore agent, map maker…) show up within this window. */
const CANON_TTL_SECONDS = 600

/**
 * Every column except `embedding` (1536-d vector, ~0.5 KB of JSON per row)
 * which no display surface uses. The FK hint picks created_by over approved_by.
 */
const CANON_COLUMNS = `
  id, name, slug, type, description, extended_lore, stability_rating, status,
  created_by, approved_by, tags, related_entities, metadata, created_at, updated_at,
  is_canon, is_private,
  creator:profiles!canon_entities_created_by_fkey(username, display_name)
`

/**
 * Extended canon entity with author info for display
 */
export interface CanonEntityWithAuthor extends Omit<CanonEntity, 'embedding'> {
  embedding?: CanonEntity['embedding']
  creator?: {
    username: string
    display_name: string | null
  } | null
}

const fetchPublicEntities = unstable_cache(
  async (status: CanonStatus, type: CanonEntityType | null, limit: number | null) => {
    let query = createPublicClient()
      .from('canon_entities')
      .select(CANON_COLUMNS)
      .eq('status', status)
      .order('name', { ascending: true })
    if (type) query = query.eq('type', type)
    if (limit) query = query.limit(limit)
    const { data, error } = await query
    // Throwing keeps a transient failure out of the cache.
    if (error) throw new Error(`canon_entities: ${error.message}`)
    // Relationships are not declared in types/database.ts, so the FK join is untyped.
    return (data ?? []) as unknown as CanonEntityWithAuthor[]
  },
  ['canon-entities-v1'],
  { tags: [CANON_TAG], revalidate: CANON_TTL_SECONDS },
)

/**
 * Fetch canon entities with author info. Cached and shared across visitors;
 * only statuses the public RLS policy allows (canonical, proposed) are valid.
 */
export async function getCanonEntities(options?: {
  status?: CanonStatus
  type?: CanonEntityType
  limit?: number
}): Promise<CanonEntityWithAuthor[]> {
  try {
    // Default to 'canonical' so proposed entities stay in the queue.
    return await fetchPublicEntities(options?.status ?? 'canonical', options?.type ?? null, options?.limit ?? null)
  } catch (error) {
    console.error('Error fetching canon entities:', error)
    return []
  }
}

const fetchPublicEntityBySlug = unstable_cache(
  async (slug: string) => {
    const { data, error } = await createPublicClient()
      .from('canon_entities')
      .select(CANON_COLUMNS)
      .eq('slug', slug)
      .maybeSingle()
    if (error) throw new Error(`canon_entities: ${error.message}`)
    return data as unknown as CanonEntityWithAuthor | null
  },
  ['canon-entity-by-slug-v1'],
  { tags: [CANON_TAG], revalidate: CANON_TTL_SECONDS },
)

/**
 * Fetch a single canon entity by slug with author info. Public entities come
 * from the shared cache; anything else (e.g. a creator's own draft) falls back
 * to an uncached, session-scoped query so RLS decides visibility.
 */
export async function getCanonEntityBySlug(slug: string): Promise<CanonEntityWithAuthor | null> {
  try {
    const cached = await fetchPublicEntityBySlug(slug)
    if (cached) return cached
  } catch (error) {
    console.error('Error fetching canon entity (cached):', error)
  }

  const supabase = await createClient()
  const { data, error } = await supabase
    .from('canon_entities')
    .select(CANON_COLUMNS)
    .eq('slug', slug)
    .maybeSingle()
  if (error) {
    console.error('Error fetching canon entity:', error)
    return null
  }
  return data as unknown as CanonEntityWithAuthor | null
}

const fetchCanonTypes = unstable_cache(
  async () => {
    const { data, error } = await createPublicClient()
      .from('canon_entities')
      .select('type')
      .eq('status', 'canonical')
    if (error) throw new Error(`canon_entities: ${error.message}`)
    return (data ?? []) as { type: string }[]
  },
  ['canon-entity-types-v1'],
  { tags: [CANON_TAG], revalidate: CANON_TTL_SECONDS },
)

/**
 * Get count of entities by type (only canonical entities shown in Archive)
 */
export async function getCanonEntityCounts(): Promise<Record<CanonEntityType, number>> {
  const counts: Record<CanonEntityType, number> = {
    character: 0,
    location: 0,
    artifact: 0,
    event: 0,
    faction: 0,
    concept: 0,
    creature: 0,
    monster: 0,
  }

  let rows: { type: string }[]
  try {
    rows = await fetchCanonTypes()
  } catch (error) {
    console.error('Error fetching entity counts:', error)
    return counts
  }

  for (const entity of rows) {
    const entityType = entity.type as CanonEntityType
    if (entityType in counts) counts[entityType]++
  }
  return counts
}
