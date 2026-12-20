/**
 * Library Cross-Linker
 *
 * Looks up canonical Everloop entities that reference SRD compendium items by name.
 * This is what differentiates the Everloop Library from DDB — a clicked monster/spell/item
 * shows the canon stories and entities it appears in.
 */

import { unstable_cache } from 'next/cache'
import { createPublicClient } from '@/lib/supabase/server'
import { CANON_TAG } from '@/lib/data/canon'

export interface CanonReference {
  id: string
  name: string
  type: string
  slug: string | null
  description: string | null
}

// Canonical rows are public, so results are shared across visitors and cached.
const lookup = unstable_cache(
  async (term: string, limit: number): Promise<CanonReference[]> => {
    const { data, error } = await createPublicClient()
      .from('canon_entities')
      .select('id, name, type, slug, description')
      .or(`name.ilike.%${term}%,description.ilike.%${term}%`)
      .eq('status', 'canonical')
      .limit(limit)
    if (error) throw new Error(`canon cross-links: ${error.message}`)
    return data ?? []
  },
  ['library-canon-refs-v1'],
  { tags: [CANON_TAG], revalidate: 3600 },
)

export async function findCanonReferences(searchTerm: string, limit = 6): Promise<CanonReference[]> {
  if (!searchTerm || searchTerm.length < 3) return []
  // Strip PostgREST filter syntax characters so user input cannot alter the .or() expression.
  const term = searchTerm.replace(/[,()*%\\:."']/g, ' ').trim()
  if (term.length < 3) return []
  try {
    return await lookup(term, limit)
  } catch (error) {
    console.error('[library] canon cross-link lookup failed:', error)
    return []
  }
}
