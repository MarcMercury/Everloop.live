import 'server-only'
import { getRegionById, type RegionId } from '@/lib/data/regions'
import { LOCATION_DESCRIPTIONS } from '@/lib/data/location-descriptions'
import { createAdminClient } from '@/lib/supabase/server'
import { CAMPAIGNS, INDEX, REGION_ORDER } from './content'
import { getPlace } from './geo'

// Generated media is cached globally by content key so each asset is paid for
// once. Prompts are ALWAYS built server-side from content — clients can only
// name a key, never supply prompt text.

export const MEDIA_BUCKET = 'mission-media'

const STYLE =
  'Painterly hand-illustrated dark fantasy, muted teal, moss and antique-gold palette, soft volumetric light, quiet and contemplative mood, no text, no lettering, no watermark, no UI.'

function admin() {
  const client = createAdminClient()
  if (!client) throw new Error('Supabase service role is not configured')
  return client
}

export interface MediaRow {
  key: string
  kind: 'art' | 'voice' | 'line' | 'ambience' | 'sfx' | 'model'
  status: 'pending' | 'ready' | 'failed'
  url: string | null
  meta: Record<string, unknown>
  updated_at: string
}

function regionLine(region: RegionId): string {
  const r = getRegionById(region)
  return r ? `Setting: ${r.name} — ${r.description}` : ''
}

/** Builds the image prompt for an art key, or null if the key is not real content. */
export function artPrompt(key: string): string | null {
  const [type, a, ...rest] = key.split(':')
  const b = rest.join(':')
  if (type === 'hero' && REGION_ORDER.includes(a as RegionId)) {
    const p = CAMPAIGNS[a as RegionId].protagonist
    return `Character portrait, chest-up, of ${p.name}, ${p.epithet}: ${p.look}. ${regionLine(a as RegionId)} ${STYLE}`
  }
  if (type === 'npc') {
    const npc = INDEX.npcs.get(a)
    if (!npc) return null
    return `Character portrait, chest-up, of ${npc.value.name}, ${npc.value.role}: ${npc.value.look}. ${regionLine(npc.region)} ${STYLE}`
  }
  if (type === 'scene' && REGION_ORDER.includes(a as RegionId) && getPlace(a as RegionId, b)) {
    const description = LOCATION_DESCRIPTIONS[b] ?? ''
    return `Wide establishing landscape illustration of ${b}. ${description} ${regionLine(a as RegionId)} Cinematic wide shot, sense of scale, no characters in the foreground. ${STYLE}`
  }
  if (type === 'foe') {
    const m = INDEX.missions.get(a)?.value.encounter
    if (!m) return null
    const wrongness = m.origin === 'person' ? '' : 'Its body does not obey natural rules: faint Drift-light leaks through cracks in its form, edges that flicker like a bad memory.'
    return `Creature illustration of ${m.name}: ${m.description} ${wrongness} ${regionLine(INDEX.missions.get(a)!.region)} Dramatic, menacing but not gory. ${STYLE}`
  }
  if (type === 'clue') {
    const clue = INDEX.clues.get(a)?.value
    if (!clue?.art) return null
    return `Still-life illustration of a clue in a traveler's journal: ${clue.art}. Close-up, tactile detail, parchment and ink. ${STYLE}`
  }
  if (type === 'shard') {
    const arc = INDEX.arcs.get(a)?.value
    if (!arc) return null
    return `A Shard of a broken Anchor: ${arc.shard}. It glows faintly from within and seems to lean toward something far away. Centered object on dark cloth, reverent lighting. ${STYLE}`
  }
  return null
}

/** 3D prompt for a claimed Shard (Meshy text-to-3D). */
export function modelPrompt(arcId: string): string | null {
  const arc = INDEX.arcs.get(arcId)?.value
  if (!arc) return null
  return `${arc.shardName}: ${arc.shard}. A single fantasy crystal relic, game-ready prop, glowing inner light, intricate.`
}

export { admin as missionAdmin }

export async function getMedia(keys: string[]): Promise<Record<string, string>> {
  if (!keys.length) return {}
  const { data } = await admin().from('mission_media').select('key, url, status').in('key', [...new Set(keys)])
  const out: Record<string, string> = {}
  for (const row of (data ?? []) as Array<Pick<MediaRow, 'key' | 'url' | 'status'>>) if (row.status === 'ready' && row.url) out[row.key] = row.url
  return out
}

export async function getMediaRow(key: string): Promise<MediaRow | null> {
  const { data } = await admin().from('mission_media').select('*').eq('key', key).maybeSingle()
  return (data as MediaRow | null) ?? null
}

/**
 * Claims a key for generation. Returns false when another request is already
 * generating it (pending for under two minutes) so concurrent players don't
 * pay twice.
 */
export async function claimMedia(key: string, kind: MediaRow['kind'], meta: Record<string, unknown> = {}): Promise<boolean> {
  const existing = await getMediaRow(key)
  if (existing?.status === 'ready') return false
  if (existing?.status === 'pending' && Date.now() - new Date(existing.updated_at).getTime() < 120_000) return false
  const { error } = await admin()
    .from('mission_media')
    .upsert({ key, kind, status: 'pending', meta: { ...(existing?.meta ?? {}), ...meta }, updated_at: new Date().toISOString() })
  return !error
}

export async function finishMedia(key: string, patch: { status: MediaRow['status']; url?: string | null; meta?: Record<string, unknown> }) {
  const existing = await getMediaRow(key)
  await admin()
    .from('mission_media')
    .update({ status: patch.status, url: patch.url ?? existing?.url ?? null, meta: { ...(existing?.meta ?? {}), ...(patch.meta ?? {}) }, updated_at: new Date().toISOString() })
    .eq('key', key)
}

export async function uploadMedia(path: string, body: Buffer | Uint8Array, contentType: string): Promise<string> {
  const client = admin()
  const { error } = await client.storage.from(MEDIA_BUCKET).upload(path, body, { contentType, upsert: true })
  if (error) throw new Error(`Upload failed: ${error.message}`)
  return client.storage.from(MEDIA_BUCKET).getPublicUrl(path).data.publicUrl
}

export function storagePath(key: string, ext: string): string {
  return `${key.replace(/[^a-zA-Z0-9:_-]+/g, '-').replace(/:/g, '/')}.${ext}`
}
