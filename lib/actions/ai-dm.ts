'use server'

import { createClient } from '@/lib/supabase/server'
import { rateLimitError } from '@/lib/rate-limit'
import type { SceneMood } from '@/types/quest'
import { attachDmSecrets, QUEST_NPC_PUBLIC_COLUMNS } from '@/lib/quests/columns'
import { AI_MODELS } from '@/lib/ai/models'
import { getInkBeatPrompt } from '@/lib/quests/ink-context'

/**
 * AI Co-DM System
 * 
 * Provides AI-powered narrative assistance for campaign sessions:
 * - NPC dialogue generation (in-character)
 * - Scene narration and descriptions
 * - Dynamic event suggestions based on context
 * - Consequence generation for player actions
 * - Lore-accurate content grounded in Everloop canon
 */

interface AINarrationInput {
  campaignId: string
  sessionId: string
  prompt: string
  context?: {
    sceneMood?: string
    sceneDescription?: string
    recentMessages?: string[]
    activeNpcs?: string[]
    playerNames?: string[]
    worldEra?: string
    frayIntensity?: number
  }
  type: 'narration' | 'npc_dialogue' | 'event' | 'consequence' | 'description'
}

interface AINarrationResult {
  success: boolean
  content?: string
  suggestedMood?: string
  error?: string
}

/**
 * Generate AI narration and post it as a campaign message
 */
export async function generateAINarration(input: AINarrationInput): Promise<AINarrationResult> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) return { success: false, error: 'Not authenticated' }

  // Verify user is the DM
  const { data: campaign } = await supabase
    .from('quests')
    .select('id, dm_id, settings')
    .eq('id', input.campaignId)
    .single()

  const campaignRow = campaign as unknown as { id: string; dm_id: string; settings: Record<string, unknown> } | null
  if (!campaignRow || campaignRow.dm_id !== user.id) {
    return { success: false, error: 'Only the DM can use AI narration' }
  }

  const limitError = await rateLimitError(supabase, user.id, 'ai:text', 'ai-narration')
  if (limitError) return { success: false, error: limitError }

  // Build the system prompt based on Everloop lore (+ the DM's authored ink beat, if any)
  const inkBeat = await getInkBeatPrompt(supabase, input.sessionId)
  const systemPrompt = buildSystemPrompt(input) + (inkBeat ? `\n\n${inkBeat}` : '')
  const userPrompt = buildUserPrompt(input)

  try {
    // Lazy-load OpenAI to avoid import cost when not used
    const { openaiClient } = await import('@/lib/usage/openai')
    const openai = openaiClient('ai-narration')

    const completion = await openai.chat.completions.create({
      model: AI_MODELS.text,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      max_tokens: 500,
      temperature: 0.85,
    })

    const content = completion.choices[0]?.message?.content?.trim()
    if (!content) {
      return { success: false, error: 'AI returned empty response' }
    }

    // Auto-detect mood from generated content
    const suggestedMood = detectMoodFromContent(content)

    // Post as a campaign message
    const messageType = input.type === 'npc_dialogue' ? 'ai_narration' : 'narration'

    await supabase
      .from('quest_messages')
      .insert({
        session_id: input.sessionId,
        quest_id: input.campaignId,
        sender_id: user.id,
        message_type: messageType,
        content,
        character_name: input.type === 'npc_dialogue' ? 'AI Co-DM' : undefined,
        reference_data: {
          ai_generated: true,
          prompt_type: input.type,
          suggested_mood: suggestedMood,
        },
      })

    // Auto-update scene mood if narration suggests a shift
    if (suggestedMood && suggestedMood !== input.context?.sceneMood) {
      const { data: sessionData } = await supabase
        .from('quest_sessions')
        .select('active_scene_id')
        .eq('id', input.sessionId)
        .single()

      const sessionRow = sessionData as unknown as { active_scene_id: string | null } | null
      if (sessionRow?.active_scene_id) {
        await supabase
          .from('quest_scenes')
          .update({ mood: suggestedMood })
          .eq('id', sessionRow.active_scene_id)
          .eq('quest_id', input.campaignId)
      }
    }

    return { success: true, content, suggestedMood }
  } catch (err) {
    console.error('[AI Co-DM] Generation failed:', err)
    return { success: false, error: 'AI generation failed. Try again.' }
  }
}

/**
 * Generate NPC dialogue in character
 */
export async function generateNPCDialogue(
  campaignId: string,
  sessionId: string,
  npcName: string,
  npcPersonality: string | null,
  npcVoiceStyle: string | null,
  playerAction: string,
  context?: { sceneMood?: string; sceneDescription?: string }
): Promise<AINarrationResult> {
  return generateAINarration({
    campaignId,
    sessionId,
    prompt: `The player says/does: "${playerAction}". Generate a response from the NPC "${npcName}".`,
    context: {
      ...context,
      activeNpcs: [
        `${npcName} (personality: ${npcPersonality ?? 'mysterious'}, voice: ${npcVoiceStyle ?? 'calm'})`
      ],
    },
    type: 'npc_dialogue',
  })
}

/**
 * Generate scene description narration
 */
export async function generateSceneNarration(
  campaignId: string,
  sessionId: string,
  sceneTitle: string,
  sceneMood: string,
  sceneDescription: string | null,
  additionalContext?: string
): Promise<AINarrationResult> {
  return generateAINarration({
    campaignId,
    sessionId,
    prompt: `Describe the scene: "${sceneTitle}". ${additionalContext ?? ''}`,
    context: {
      sceneMood,
      sceneDescription: sceneDescription ?? undefined,
    },
    type: 'narration',
  })
}

/**
 * Generate consequences for a player action
 */
export async function generateConsequence(
  campaignId: string,
  sessionId: string,
  playerAction: string,
  rollResult?: { total: number; dc?: number; success?: boolean },
  context?: { sceneMood?: string; frayIntensity?: number }
): Promise<AINarrationResult> {
  let prompt = `A player does: "${playerAction}".`
  if (rollResult) {
    prompt += ` They rolled ${rollResult.total}${rollResult.dc ? ` against DC ${rollResult.dc}` : ''}.`
    prompt += rollResult.success ? ' They succeeded.' : ' They failed.'
  }
  prompt += ' Describe what happens next.'

  return generateAINarration({
    campaignId,
    sessionId,
    prompt,
    context,
    type: 'consequence',
  })
}

// =====================================================
// MOOD DETECTION
// =====================================================

const MOOD_KEYWORDS: Partial<Record<SceneMood, string[]>> = {
  tense: ['tension', 'uneasy', 'danger', 'threat', 'watchful', 'nervous', 'tight', 'braced', 'standoff', 'edge'],
  mysterious: ['mystery', 'strange', 'whisper', 'shadow', 'riddle', 'enigma', 'shimmer', 'unknown', 'faint', 'veil'],
  peaceful: ['calm', 'gentle', 'warm', 'quiet', 'serene', 'sunlight', 'breeze', 'rest', 'tranquil', 'birdsong'],
  chaotic: ['chaos', 'explosion', 'shatter', 'scream', 'storm', 'collapse', 'roar', 'frenzy', 'crash', 'rampage'],
  dark: ['darkness', 'dread', 'cold', 'abyss', 'void', 'grim', 'shadow', 'bleak', 'decay', 'tomb'],
  triumphant: ['victory', 'triumph', 'glory', 'cheer', 'hero', 'rise', 'conquer', 'celebrate', 'radiant', 'dawn'],
  horror: ['horror', 'blood', 'scream', 'terror', 'grotesque', 'flesh', 'crawl', 'nightmare', 'writhe', 'dread'],
  wonder: ['wonder', 'awe', 'starlight', 'crystal', 'luminous', 'breathtaking', 'shimmer', 'vast', 'infinite', 'celestial'],
  melancholy: ['sorrow', 'loss', 'rain', 'tears', 'fading', 'memory', 'grief', 'lonely', 'echo', 'weep'],
}

/**
 * Detect the dominant mood from AI-generated narrative content.
 * Uses keyword frequency scoring across mood categories.
 */
function detectMoodFromContent(content: string): SceneMood | undefined {
  const lower = content.toLowerCase()
  const scores: Record<string, number> = {}

  for (const [mood, keywords] of Object.entries(MOOD_KEYWORDS)) {
    scores[mood] = 0
    for (const kw of keywords) {
      if (lower.includes(kw)) scores[mood]++
    }
  }

  // Find highest scoring mood (minimum 2 keyword hits to avoid false positives)
  let bestMood: SceneMood | undefined
  let bestScore = 1 // threshold: at least 2 hits
  for (const [mood, score] of Object.entries(scores)) {
    if (score > bestScore) {
      bestScore = score
      bestMood = mood as SceneMood
    }
  }

  return bestMood
}

// =====================================================
// PROMPT BUILDING
// =====================================================

function buildSystemPrompt(input: AINarrationInput): string {
  const fray = input.context?.frayIntensity ?? 0.5

  let prompt = `You are the AI Co-DM for Everloop: Live Quest Engine.

WORLD CONTEXT:
Everloop is a universe folding, bending, and tearing in on itself. Reality is fractured into Shards — broken remnants of the Anchors that once held the world together. The Pattern is the underlying code of existence, woven by the First Architects. The Fray is the entropy eating at reality's edges — where the Pattern frays, reality collapses, and the Drift leaks through.

SHARDS:
Every region contains an unknown number of Shards, scattered, hidden, guarded, or forgotten. Shards pull toward one another. They are not just objects — they are gravity. People don't collect them; they are drawn into alignment with them. Some wield Shards without knowing what they hold. Others build empires atop them. Every story in the Everloop ultimately bends toward a Shard, whether the characters realize it or not.

MONSTERS:
Monsters are not native to the Everloop. They appeared only after the Fray — the breaking of the world by the Rogue Architects. They are fragments of the Drift that entered uncontrolled: forms not bound by the Pattern, broken combinations of matter, memory, and intent. Where the Fray is strongest, Monsters manifest — creatures that don't follow logic, bodies that don't hold consistent shape. If a Monster appears, reality broke there for a reason, and that reason connects to a Shard or the Fray.

Monster types (use naturally, never label):
- Pure Drift Intrusions: alien, unstable, no recognizable biology
- Corrupted Reality: warped animals, people, or objects — part Everloop, part Drift
- Echo Constructs: formed from memory, repeat actions, not fully alive or gone

Dreamers can glimpse alternate paths. Vaultkeepers guard hidden knowledge. Unlike them, Monsters don't understand the Pattern — they are unfiltered existence.

Current Fray Intensity: ${Math.round(fray * 100)}% — ${fray > 0.7 ? 'reality is deeply unstable — Monsters stir, shapes in the periphery don\'t hold, the Drift presses close' : fray > 0.4 ? 'the world hums with tension — things move at the edge of sight, and the ground remembers what should not be' : 'relative calm, but echoes of fracture linger — even in stillness, something pulls beneath the surface'}.

RULES:
- Write in second person ("You see...") for narration
- Write in first person for NPC dialogue
- Keep responses under 3 paragraphs
- Be evocative and atmospheric, matching the scene mood
- Reference Everloop lore naturally (Shards, the Fray, the Pattern, Monsters)
- Never break character or mention game mechanics directly
- Create tension and wonder — this is contemplative, high-function storytelling
- Every narrative thread should subtly bend toward a Shard — a hidden force shaping events
- Monsters should feel like consequences of instability, not random encounters
- When introducing a Monster, imply what broke in reality to let it through`

  if (input.context?.sceneMood) {
    prompt += `\n\nSCENE MOOD: ${input.context.sceneMood}`
  }
  if (input.context?.sceneDescription) {
    prompt += `\nSCENE: ${input.context.sceneDescription}`
  }
  if (input.context?.activeNpcs?.length) {
    prompt += `\nACTIVE NPCs: ${input.context.activeNpcs.join(', ')}`
  }

  return prompt
}

function buildUserPrompt(input: AINarrationInput): string {
  switch (input.type) {
    case 'narration':
      return `Write atmospheric narration: ${input.prompt}`
    case 'npc_dialogue':
      return `Write NPC dialogue response: ${input.prompt}`
    case 'event':
      return `Generate a dramatic event: ${input.prompt}`
    case 'consequence':
      return `Describe the consequence: ${input.prompt}`
    case 'description':
      return `Write a vivid description: ${input.prompt}`
    default:
      return input.prompt
  }
}

// =====================================================
// FACTION EVENT ENGINE ("Living World Clock")
// =====================================================

interface FactionEvent {
  faction: string
  action: string
  consequence: string
  affectedLocation: string | null
  frayShift: number // -0.1 to +0.1
  mood: string
}

interface WorldClockResult {
  success: boolean
  events?: FactionEvent[]
  narrativeSummary?: string
  error?: string
}

/**
 * Advance the world clock — simulate faction moves during downtime.
 * Call this when players finish a Long Rest or a session ends.
 * Each faction makes one "move" based on their goals, and the results
 * are posted as 'event' messages to the campaign log.
 */
export async function advanceWorldClock(
  campaignId: string,
  sessionId: string,
  trigger: 'long_rest' | 'session_end' | 'time_skip'
): Promise<WorldClockResult> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { success: false, error: 'Not authenticated' }

  // Verify DM
  const { data: campaign } = await supabase
    .from('quests')
    .select('id, dm_id, fray_intensity, settings, world_era')
    .eq('id', campaignId)
    .single()

  const campaignRow = campaign as unknown as {
    id: string; dm_id: string; fray_intensity: number | null;
    settings: Record<string, unknown> | null; world_era: string | null
  } | null

  if (!campaignRow || campaignRow.dm_id !== user.id) {
    return { success: false, error: 'Only the DM can advance the world clock' }
  }

  const limitError = await rateLimitError(supabase, user.id, 'ai:text', 'world-clock')
  if (limitError) return { success: false, error: limitError }

  // Gather faction NPCs
  const { data: npcsData } = await supabase
    .from('quest_npcs')
    .select(QUEST_NPC_PUBLIC_COLUMNS)
    .eq('quest_id', campaignId)

  const { npcs: npcsWithSecrets } = await attachDmSecrets(supabase, campaignId, {
    npcs: (npcsData ?? []) as unknown as Array<{ id: string }>,
  })
  const npcs = npcsWithSecrets as unknown as Array<{
    id: string; name: string; npc_type: string;
    personality: string | null; motivations: string | null;
    secrets: string | null; description: string | null
  }>

  if (npcs.length === 0) {
    return { success: false, error: 'No NPCs in this campaign to simulate' }
  }

  // Get recent events for context
  const { data: recentMessages } = await supabase
    .from('quest_messages')
    .select('content, message_type')
    .eq('quest_id', campaignId)
    .in('message_type', ['event', 'narration', 'ai_narration'])
    .order('created_at', { ascending: false })
    .limit(10)

  const recentContext = (recentMessages ?? [])
    .map((m: { content: string }) => m.content)
    .reverse()
    .join('\n')

  // Get current scenes for location context
  const { data: scenes } = await supabase
    .from('quest_scenes')
    .select('title, mood, narration, status')
    .eq('quest_id', campaignId)
    .in('status', ['prepared', 'active', 'completed'])
    .limit(10)

  const sceneContext = (scenes ?? [])
    .map((s: { title: string; mood: string; status: string }) => `${s.title} (${s.mood}, ${s.status})`)
    .join(', ')

  const fray = campaignRow.fray_intensity ?? 0.5

  // Build the prompt for faction simulation
  const factionList = npcs.map(n =>
    `- **${n.name}** (${n.npc_type}): ${n.motivations || n.description || 'Unknown goals'}${n.secrets ? ` [SECRET: ${n.secrets}]` : ''}`
  ).join('\n')

  try {
    const { openaiClient } = await import('@/lib/usage/openai')
    const openai = openaiClient('world-clock')

    const completion = await openai.chat.completions.create({
      model: AI_MODELS.text,
      messages: [
        {
          role: 'system',
          content: `You are the World Clock Engine for Everloop. You simulate what factions and NPCs do OFF-SCREEN during player downtime.

WORLD STATE:
- Fray Intensity: ${Math.round(fray * 100)}%
- Trigger: ${trigger === 'long_rest' ? 'Players are resting (8 hours pass)' : trigger === 'session_end' ? 'Session ended (days may pass)' : 'Time skip'}
- Active Scenes: ${sceneContext || 'None'}

CORE PRINCIPLES:
- Everything in the Everloop bends toward the Shards. Faction moves should reflect this — NPCs may seek Shards, guard them unknowingly, or be pulled into conflicts shaped by them
- Monsters appear where the Fray is strongest. Higher Fray means more chaotic manifestations — creatures formed from Drift leaking through broken reality
- The Fray is not random entropy. It has direction. Where Shards are disturbed, the Fray deepens. Where Shards are united, the Fray may recede — or tear open further
- Monsters are consequences, not random encounters. If a Monster appears in a faction event, something broke in reality nearby

RULES:
- Each NPC/faction makes ONE move aligned with their motivations
- Moves should be consequential but not campaign-ending
- Higher Fray means more chaotic/unpredictable events and potential Monster sightings
- Reference Everloop lore (Shards, the Pattern, the Fray, Monsters) naturally
- Create hooks that the DM can present to players later — especially hooks that pull toward a Shard
- Faction moves should implicitly connect to the hidden forces shaping the region (Shards, instability, the Drift)
- Return VALID JSON only`
        },
        {
          role: 'user',
          content: `## Current Factions & NPCs:
${factionList}

## Recent Events:
${recentContext || 'No recent events.'}

Generate faction moves. Return a JSON object with this exact structure:
{
  "events": [
    {
      "faction": "NPC or faction name",
      "action": "What they did (1 sentence)",
      "consequence": "The visible result (1-2 sentences, atmospheric)",
      "affectedLocation": "Location name or null",
      "frayShift": 0.0,
      "mood": "tense|mysterious|dark|chaotic|peaceful"
    }
  ],
  "narrativeSummary": "A 2-3 sentence atmospheric summary of what changed in the world"
}`
        }
      ],
      max_tokens: 800,
      temperature: 0.9,
      response_format: { type: 'json_object' },
    })

    const rawContent = completion.choices[0]?.message?.content?.trim()
    if (!rawContent) {
      return { success: false, error: 'AI returned empty response' }
    }

    let parsed: { events: FactionEvent[]; narrativeSummary: string }
    try {
      parsed = JSON.parse(rawContent)
    } catch {
      return { success: false, error: 'AI returned invalid JSON' }
    }

    if (!parsed.events || !Array.isArray(parsed.events)) {
      return { success: false, error: 'AI response missing events array' }
    }

    // Post each event as a campaign message
    for (const event of parsed.events) {
      await supabase
        .from('quest_messages')
        .insert({
          session_id: sessionId,
          quest_id: campaignId,
          sender_id: user.id,
          message_type: 'event',
          content: `**${event.faction}**: ${event.action}\n\n${event.consequence}`,
          reference_data: {
            world_clock: true,
            trigger,
            faction: event.faction,
            affected_location: event.affectedLocation,
            fray_shift: event.frayShift,
            suggested_mood: event.mood,
          },
        })
    }

    // Post the narrative summary
    if (parsed.narrativeSummary) {
      await supabase
        .from('quest_messages')
        .insert({
          session_id: sessionId,
          quest_id: campaignId,
          sender_id: user.id,
          message_type: 'narration',
          content: `🌍 *The world turns...*\n\n${parsed.narrativeSummary}`,
          reference_data: { world_clock: true, summary: true, trigger },
        })
    }

    // Update fray intensity based on cumulative faction shifts
    const totalFrayShift = parsed.events.reduce((sum, e) => sum + (e.frayShift || 0), 0)
    if (totalFrayShift !== 0) {
      const newFray = Math.max(0, Math.min(1, fray + totalFrayShift))
      await supabase
        .from('quests')
        .update({ fray_intensity: newFray })
        .eq('id', campaignId)
    }

    return {
      success: true,
      events: parsed.events,
      narrativeSummary: parsed.narrativeSummary,
    }
  } catch (err) {
    console.error('[World Clock] Generation failed:', err)
    return { success: false, error: 'World clock simulation failed' }
  }
}
