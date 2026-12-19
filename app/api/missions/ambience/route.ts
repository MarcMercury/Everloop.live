import { NextResponse } from 'next/server'
import { generateSoundEffect } from '@/lib/elevenlabs'
import type { RegionId } from '@/lib/data/regions'
import { CAMPAIGNS, REGION_ORDER } from '@/lib/missions/content'
import { claimMedia, finishMedia, getMediaRow, storagePath, uploadMedia } from '@/lib/missions/media'
import { rateLimitResponse } from '@/lib/rate-limit'
import { createClient } from '@/lib/supabase/server'

export const maxDuration = 60

interface FreesoundHit {
  id: number
  name: string
  username: string
  license: string
  previews?: { 'preview-hq-mp3'?: string }
}

/** Looping region soundscape: a CC Freesound recording, else an ElevenLabs ambience. Cached per region. */
export async function GET(request: Request) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Sign in required' }, { status: 401 })

  const region = new URL(request.url).searchParams.get('region') as RegionId
  if (!REGION_ORDER.includes(region)) return NextResponse.json({ error: 'Unknown region' }, { status: 400 })
  const key = `ambience:${region}`
  const existing = await getMediaRow(key)
  if (existing?.status === 'ready' && existing.url) return NextResponse.json({ url: existing.url, credit: existing.meta.credit ?? null })
  if (!(await claimMedia(key, 'ambience'))) return NextResponse.json({ pending: true }, { status: 202 })

  const query = CAMPAIGNS[region].ambience
  try {
    const token = process.env.FREESOUND_API_KEY
    if (token) {
      const url = new URL('https://freesound.org/apiv2/search/text/')
      url.searchParams.set('query', query)
      url.searchParams.set('filter', 'duration:[40 TO 600] license:"Creative Commons 0"')
      url.searchParams.set('sort', 'rating_desc')
      url.searchParams.set('page_size', '5')
      url.searchParams.set('fields', 'id,name,username,license,previews')
      url.searchParams.set('token', token)
      const res = await fetch(url)
      if (res.ok) {
        const hit = ((await res.json()) as { results?: FreesoundHit[] }).results?.find((r) => r.previews?.['preview-hq-mp3'])
        if (hit) {
          const credit = `“${hit.name}” by ${hit.username} (Freesound, CC0)`
          await finishMedia(key, { status: 'ready', url: hit.previews!['preview-hq-mp3']!, meta: { credit, source: `https://freesound.org/s/${hit.id}/` } })
          return NextResponse.json({ url: hit.previews!['preview-hq-mp3'], credit })
        }
      }
    }
    if (!process.env.ELEVENLABS_API_KEY) throw new Error('No ambience source configured')
    const limited = await rateLimitResponse(supabase, user.id, 'ai:audio', 'mission-ambience')
    if (limited) {
      await finishMedia(key, { status: 'failed' })
      return limited
    }
    const audio = await generateSoundEffect({ text: `${query}, seamless calm ambient loop, no music, no voices`, duration_seconds: 22, prompt_influence: 0.4 })
    const url = await uploadMedia(storagePath(key, 'mp3'), audio, 'audio/mpeg')
    await finishMedia(key, { status: 'ready', url, meta: { credit: 'Generated with ElevenLabs' } })
    return NextResponse.json({ url, credit: 'Generated with ElevenLabs' })
  } catch (e) {
    await finishMedia(key, { status: 'failed', meta: { error: (e as Error).message } })
    return NextResponse.json({ error: 'No ambience available' }, { status: 502 })
  }
}
