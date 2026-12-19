import { NextResponse } from 'next/server'
import { generateSoundEffect } from '@/lib/elevenlabs'
import { claimMedia, finishMedia, getMediaRow, storagePath, uploadMedia } from '@/lib/missions/media'
import { rateLimitResponse } from '@/lib/rate-limit'
import { createClient } from '@/lib/supabase/server'

export const maxDuration = 60

/** The game's small fixed set of sound cues, generated once with ElevenLabs. */
const CUES: Record<string, { text: string; seconds: number }> = {
  solve: { text: 'soft crystalline chime resolving upward, a lock of light clicking open, magical, gentle', seconds: 2 },
  fail: { text: 'muted low wooden knock and a faint discordant hum, a puzzle not quite right', seconds: 1.5 },
  clue: { text: 'quill scratching on parchment followed by a soft page turn', seconds: 2 },
  hit: { text: 'heavy fantasy weapon impact on hide, short, punchy', seconds: 1 },
  hurt: { text: 'a sharp grunt muffled by cloth and a body stumbling on dirt', seconds: 1 },
  claim: { text: 'deep resonant bell swelling into a shimmering choir of crystal tones, awe, revelation', seconds: 5 },
  fray: { text: 'reality tearing like silk, reversed whispers, warped low drone', seconds: 3 },
  travel: { text: 'footsteps on a forest path, leather creaking, a few steps', seconds: 2 },
}

export async function GET(request: Request) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Sign in required' }, { status: 401 })

  const name = new URL(request.url).searchParams.get('name') ?? ''
  const cue = CUES[name]
  if (!cue) return NextResponse.json({ error: 'Unknown cue' }, { status: 400 })
  const key = `sfx:${name}`
  const existing = await getMediaRow(key)
  if (existing?.status === 'ready' && existing.url) return NextResponse.json({ url: existing.url })
  if (!process.env.ELEVENLABS_API_KEY) return NextResponse.json({ error: 'Sound is not configured' }, { status: 503 })

  const limited = await rateLimitResponse(supabase, user.id, 'ai:audio', 'mission-sfx')
  if (limited) return limited
  if (!(await claimMedia(key, 'sfx'))) return NextResponse.json({ pending: true }, { status: 202 })
  try {
    const audio = await generateSoundEffect({ text: cue.text, duration_seconds: cue.seconds, prompt_influence: 0.6 })
    const url = await uploadMedia(storagePath(key, 'mp3'), audio, 'audio/mpeg')
    await finishMedia(key, { status: 'ready', url })
    return NextResponse.json({ url })
  } catch (e) {
    await finishMedia(key, { status: 'failed', meta: { error: (e as Error).message } })
    return NextResponse.json({ error: 'Sound generation failed' }, { status: 502 })
  }
}
