import { createClient } from '@/lib/supabase/server'
import { NextRequest } from 'next/server'
import type OpenAI from 'openai'
import { openaiClient } from '@/lib/usage/openai'
import { z } from 'zod'
import { parseBody } from '@/lib/api/parse-body'
import { rateLimitResponse } from '@/lib/rate-limit'
import { AI_MODELS } from '@/lib/ai/models'

export const runtime = 'nodejs'
export const maxDuration = 30

const LoreChatSchema = z.object({
  question: z.string().min(1).max(2000),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().max(8000),
      })
    )
    .max(20)
    .optional(),
})

interface LoreEntity {
  id: string
  name: string
  type: string
  description: string | null
  extended_lore: Record<string, unknown> | null
  tags: string[] | null
  similarity: number
}

export async function POST(request: NextRequest) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    })
  }

  const limited = await rateLimitResponse(supabase, user.id, 'ai:text', 'lore-chat')
  if (limited) return limited

  const parsed = await parseBody(request, LoreChatSchema)
  if (!parsed.ok) return parsed.response
  const { question, history } = parsed.data

  try {
    const openai = openaiClient('lore-chat')

    // Step 1: Generate embedding for the user's question
    const embeddingResponse = await openai.embeddings.create({
      model: AI_MODELS.embedding,
      input: question.slice(0, 4000),
    })
    const embedding = embeddingResponse.data[0].embedding

    // Step 2: Retrieve relevant canon entities via vector similarity
    const { data: loreData, error: loreError } = await supabase.rpc('match_canon_entities', {
      query_embedding: embedding,
      match_threshold: 0.25,
      match_count: 10,
    } as unknown as undefined) as { data: LoreEntity[] | null; error: Error | null }

    if (loreError) {
      console.error('[Lore Chat] Vector search error:', loreError)
    }

    const entities = (loreData ?? []) as LoreEntity[]

    // Step 3: Also fetch canonical stories that might be relevant (keyword search)
    const keywords = question.split(/\s+/).filter(w => w.length > 3).slice(0, 3)
    let storyContext = ''
    if (keywords.length > 0) {
      const searchTerm = keywords[0]
      const { data: stories } = await supabase
        .from('stories')
        .select('title, summary')
        .eq('canon_status', 'canonical')
        .ilike('title', `%${searchTerm}%`)
        .limit(3)

      if (stories && stories.length > 0) {
        storyContext = (stories as Array<{ title: string; summary: string | null }>).map(s =>
          `Story: "${s.title}"\n${s.summary || ''}`
        ).join('\n\n---\n\n')
      }
    }

    // Step 3b: Fetch world state context in parallel (Shards, regional Fray, convergence)
    const [
      { data: convergence },
      { data: regionalStates },
      { data: recentEvents },
    ] = await Promise.all([
      supabase.rpc('get_convergence_state'),
      supabase
        .from('regional_state')
        .select('region_name, fray_intensity, stability_index, shards_known, shards_gathered')
        .order('fray_intensity', { ascending: false })
        .limit(8),
      supabase
        .from('world_events')
        .select('title, description, event_type, severity, region_id')
        .eq('is_visible', true)
        .order('created_at', { ascending: false })
        .limit(5),
    ])

    let worldStateContext = ''
    if (convergence) {
      worldStateContext += `\nWorld Phase: ${convergence.world_phase}`
      worldStateContext += `\nGlobal Fray Intensity: ${(Number(convergence.global_fray_intensity) * 100).toFixed(1)}%`
      worldStateContext += `\nShards Gathered: ${convergence.gathered_shards}/${convergence.total_shards}`
      worldStateContext += `\nConvergence: ${convergence.convergence_percentage}%`
    }

    if (regionalStates && regionalStates.length > 0) {
      worldStateContext += '\n\nRegional Status:'
      for (const r of regionalStates as Array<{region_name: string; fray_intensity: number; stability_index: number; shards_known: number; shards_gathered: number}>) {
        worldStateContext += `\n- ${r.region_name}: Fray ${(r.fray_intensity * 100).toFixed(0)}%, Stability ${(r.stability_index * 100).toFixed(0)}%, Shards ${r.shards_gathered}/${r.shards_known} gathered`
      }
    }

    if (recentEvents && recentEvents.length > 0) {
      worldStateContext += '\n\nRecent World Events:'
      for (const e of recentEvents as Array<{title: string; description: string | null; event_type: string; severity: string; region_id: string | null}>) {
        worldStateContext += `\n- [${e.severity}] ${e.title}: ${e.description ?? 'No details'} (${e.event_type}${e.region_id ? `, in ${e.region_id}` : ''})`
      }
    }

    // Step 4: Build RAG context
    const loreContext = entities.length > 0
      ? entities.map(e => {
          const loreDetails = e.extended_lore
            ? Object.entries(e.extended_lore)
                .filter(([key]) => key !== 'image_url')
                .map(([key, value]) => `  ${key}: ${JSON.stringify(value)}`)
                .join('\n')
            : ''
          return `**${e.name}** (${e.type}) [match: ${(e.similarity * 100).toFixed(0)}%]
${e.description || 'No description'}
${loreDetails ? loreDetails : ''}
Tags: ${e.tags?.join(', ') || 'none'}`
        }).join('\n\n---\n\n')
      : 'No specific lore entries matched this query.'

    // Step 5: Stream the AI response
    const systemPrompt = `You are the Lore Oracle of Everloop — the living memory of the world.

ROLE: Answer questions about the Everloop universe using ONLY the provided Lore Context. If the context doesn't contain the answer, say so honestly rather than inventing lore.

WORLD OVERVIEW:
- The Pattern is the vast lattice binding time, space, and thought — woven by the First Architects
- The Fray is the unraveling edge of reality where the Pattern frays and loops collapse — caused by the Rogue Architects breaking the world
- Shards are broken remnants of the Anchors that once held the world together — scattered in unknown numbers across every region, quietly pulling toward one another. Every story in the Everloop ultimately bends toward the Shards
- The Fold is the intermediary plane of thought and design
- The Drift is the primordial sea of chaos from which the First Architects drew substance
- Monsters appeared only after the Fray — they are not native to the Everloop. They are fragments of the Drift that leaked through broken reality: forms not bound by the Pattern, broken combinations of matter, memory, and intent. Where the Fray is strongest, Monsters manifest
- Monster types include Pure Drift Intrusions (alien, unstable), Corrupted Reality (warped beings tied to Fray zones), and Echo Constructs (formed from memory, repetitive)
- Dreamers and Vaultkeepers interact with the Pattern; Monsters do not — they are unfiltered existence
- Canon entities have types: character, location, artifact, event, faction, concept, creature

NARRATIVE PRINCIPLES:
- Everything in the Everloop bends toward the Shards. A missing person leads to someone who saw a Shard. A war is fought over something no one fully understands. A ruin still stands because something beneath it holds it together
- Shards behave like gravity, not objectives — people don't collect them, they deal with consequences of them
- If Monsters appear somewhere, reality broke there for a reason — and that reason connects to a Shard or the Fray
- The world is reorganizing itself around the Shards. The Monsters are what happens when that process fails

RULES:
- Be precise. Cite entity names when referencing lore.
- If information conflicts, note the discrepancy.
- Never invent facts not in the provided context.
- If asked about something not in the lore, say "This isn't recorded in the current canon" rather than guessing.
- Keep answers concise but thorough. Use markdown formatting.
- Match the contemplative, high-function tone of Everloop.
- When discussing Shards, emphasize their gravitational nature — they pull stories and people toward them
- When discussing Monsters, emphasize they are consequences of the Fray, not random beasts`

    const messages: OpenAI.ChatCompletionMessageParam[] = [
      { role: 'system', content: systemPrompt },
    ]

    // Inject conversation history (last 6 turns max)
    if (history && Array.isArray(history)) {
      const recent = history.slice(-6)
      for (const msg of recent) {
        messages.push({ role: msg.role, content: msg.content })
      }
    }

    messages.push({
      role: 'user',
      content: `## Lore Context (Retrieved from canon database):
${loreContext}

${storyContext ? `## Relevant Canon Stories:\n${storyContext}\n\n` : ''}${worldStateContext ? `## Current World State:\n${worldStateContext}\n\n` : ''}## Question:
${question}`,
    })

    const stream = await openai.chat.completions.create({
      model: AI_MODELS.text,
      messages,
      max_tokens: 800,
      temperature: 0.4,
      stream: true,
      stream_options: { include_usage: true },
    })

    // Return as SSE stream
    const encoder = new TextEncoder()
    const readable = new ReadableStream({
      async start(controller) {
        try {
          // Send matched entities as metadata first
          const meta = {
            type: 'meta',
            entities: entities.map(e => ({
              id: e.id,
              name: e.name,
              type: e.type,
              similarity: e.similarity,
            })),
          }
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(meta)}\n\n`))

          for await (const chunk of stream) {
            const content = chunk.choices[0]?.delta?.content
            if (content) {
              controller.enqueue(
                encoder.encode(`data: ${JSON.stringify({ type: 'text', content })}\n\n`)
              )
            }
          }
          controller.enqueue(encoder.encode('data: [DONE]\n\n'))
          controller.close()
        } catch (err) {
          console.error('[Lore Chat] Streaming error:', err)
          controller.enqueue(
            encoder.encode(`data: ${JSON.stringify({ type: 'error', content: 'Stream interrupted' })}\n\n`)
          )
          controller.close()
        }
      },
    })

    return new Response(readable, {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
      },
    })
  } catch (err) {
    console.error('[Lore Chat] Error:', err)
    return new Response(JSON.stringify({ error: 'Failed to process question' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    })
  }
}
