import { NextResponse } from 'next/server'
import { z } from 'zod'
import { parseBody } from '@/lib/api/parse-body'
import { generateImage, hasAnyImageProvider } from '@/lib/image-gen'
import { artPrompt, claimMedia, finishMedia, getMediaRow, storagePath, uploadMedia } from '@/lib/missions/media'
import { rateLimitResponse } from '@/lib/rate-limit'
import { createClient } from '@/lib/supabase/server'

export const maxDuration = 120

const Body = z.object({ key: z.string().min(3).max(200) })

/** Generates (once, for everyone) the illustration for a mission content key. */
export async function POST(request: Request) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Sign in required' }, { status: 401 })

  const parsed = await parseBody(request, Body)
  if (!parsed.ok) return parsed.response
  const { key } = parsed.data
  const prompt = artPrompt(key)
  if (!prompt) return NextResponse.json({ error: 'Unknown art key' }, { status: 400 })

  const existing = await getMediaRow(key)
  if (existing?.status === 'ready' && existing.url) return NextResponse.json({ url: existing.url })
  if (!hasAnyImageProvider()) return NextResponse.json({ error: 'No image provider configured' }, { status: 503 })

  const limited = await rateLimitResponse(supabase, user.id, 'ai:image', 'mission-art')
  if (limited) return limited
  if (!(await claimMedia(key, 'art'))) return NextResponse.json({ pending: true }, { status: 202 })

  try {
    const image = await generateImage({ prompt, size: 1024, quality: 'medium', feature: 'mission-art' })
    const url = await uploadMedia(storagePath(`art:${key}`, image.contentType === 'image/png' ? 'png' : 'jpg'), image.buffer, image.contentType)
    await finishMedia(key, { status: 'ready', url, meta: { provider: image.provider } })
    return NextResponse.json({ url })
  } catch (e) {
    await finishMedia(key, { status: 'failed', meta: { error: (e as Error).message } })
    return NextResponse.json({ error: 'Art generation failed' }, { status: 502 })
  }
}
