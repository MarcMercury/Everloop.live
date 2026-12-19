import { createHash } from 'node:crypto'
import { generateText } from 'ai'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { AI_MODELS } from '@/lib/ai/models'
import { parseBody } from '@/lib/api/parse-body'
import { LOCATION_DESCRIPTIONS } from '@/lib/data/location-descriptions'
import { getRegionById } from '@/lib/data/regions'
import { CAMPAIGNS, INDEX } from '@/lib/missions/content'
import { missionAdmin } from '@/lib/missions/media'
import { loadSave } from '@/lib/missions/saves'
import { rateLimitResponse } from '@/lib/rate-limit'
import { openaiModel } from '@/lib/usage/openai'
import { createClient } from '@/lib/supabase/server'

export const maxDuration = 60

const Body = z.object({ npc: z.string().min(1).max(120), question: z.string().trim().min(2).max(300) })

/**
 * Free conversation with an NPC standing in front of the player. The model
 * only knows the NPC's persona, the place, and what this player has already
 * learned from them — it cannot reveal puzzle answers or unearned clues.
 */
export async function POST(request: Request) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Sign in required' }, { status: 401 })
  const parsed = await parseBody(request, Body)
  if (!parsed.ok) return parsed.response

  const entry = INDEX.npcs.get(parsed.data.npc)
  if (!entry) return NextResponse.json({ error: 'Unknown person' }, { status: 400 })
  const { save } = await loadSave(user.id)
  const run = save.regions[entry.region]
  if (save.active !== entry.region || run.location !== entry.value.at) {
    return NextResponse.json({ error: `${entry.value.name} is not here.` }, { status: 409 })
  }

  const limited = await rateLimitResponse(supabase, user.id, 'ai:text', 'mission-ask')
  if (limited) return limited

  const npc = entry.value
  const region = getRegionById(entry.region)
  const hero = run.character.kind === 'deck' ? run.character.name : CAMPAIGNS[entry.region].protagonist.name
  const learned = [...INDEX.missions.values()]
    .filter(({ value }) => value.npc === npc.id)
    .flatMap(({ value }) => (value.topics ?? []).filter((t) => run.missions[value.id]?.topics.includes(t.id)).map((t) => `- They asked: "${t.ask}". You said: "${t.answer}"`))
  const clues = Object.keys(save.ledger)
    .map((id) => INDEX.clues.get(id)?.value.title)
    .filter(Boolean)
    .slice(0, 30)

  const system = [
    `You are ${npc.name}, ${npc.role}, in ${npc.at}, ${region?.name}. Persona: ${npc.persona}`,
    `The place: ${LOCATION_DESCRIPTIONS[npc.at] ?? ''}`,
    `The world: the Everloop, a world being slowly unmade. The First Architects wove the Pattern and drove Anchors into it; the Anchors broke into Shards, which pull toward one another. Where reality is thin, the Fray lets the Drift leak in, and monsters are what leaks through. Most people do not understand Shards and do not speak of them plainly.`,
    `You are speaking with ${hero}, a traveler.`,
    learned.length ? `What you have already told them:\n${learned.join('\n')}` : 'You have not told them anything of importance yet.',
    clues.length ? `Things the traveler has discovered (you may react to these if they mention them): ${clues.join('; ')}.` : '',
    npc.guards?.length ? `Never reveal: ${npc.guards.join('; ')}.` : '',
    'Rules: stay in character, speak in 1–4 short sentences, plain spoken words only (no stage directions, no lists). Do not invent puzzle solutions, codes, bearings, sequences, or where any Shard is. If asked something you could not know, say so in character. Never mention games, AI, or the real world.',
  ]
    .filter(Boolean)
    .join('\n\n')

  try {
    const { text } = await generateText({ model: openaiModel('mission-npc-ask', AI_MODELS.text), system, prompt: parsed.data.question, maxOutputTokens: 220 })
    const answer = text.trim()
    const key = `ask:${createHash('sha1').update(`${npc.id}|${answer}`).digest('hex').slice(0, 20)}`
    await missionAdmin()
      .from('mission_media')
      .upsert({ key, kind: 'line', status: 'ready', meta: { npc: npc.id, text: answer }, updated_at: new Date().toISOString() })
    return NextResponse.json({ text: answer, key })
  } catch {
    return NextResponse.json({ error: `${npc.name} looks away, distracted.` }, { status: 502 })
  }
}
