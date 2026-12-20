'use server'

import { createClient } from '@/lib/supabase/server'
import type { Json } from '@/types/database'
import { MOOD_THEMES, type SceneMood } from '@/types/quest'
import { compileInk, moodFromTags, stepInk, MAX_INK_SOURCE, type InkView } from '@/lib/quests/ink-runtime'

/**
 * Ink story threads: DM-authored branching narrative (inkjs) stored in the
 * DM-only `quest_ink_scripts` / `quest_ink_runs` tables and advanced during a
 * live session. Each advance posts the passage to `quest_messages` so players
 * see it like any other narration.
 */

const MIGRATION_HINT =
  'Ink story threads are not installed yet. Run: npm run db:migrate -- supabase/migrations/20261218_001_quest_ink.sql'
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

type Supabase = Awaited<ReturnType<typeof createClient>>
type Fail = { success: false; error: string }

function isMissingTable(error: { code?: string; message?: string } | null): boolean {
  return !!error && (error.code === '42P01' || error.code === 'PGRST205' || /could not find the table/i.test(error.message ?? ''))
}

async function requireDm(supabase: Supabase, questId: string): Promise<Fail | { success: true; userId: string }> {
  if (!UUID_RE.test(questId)) return { success: false, error: 'Invalid quest id' }
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { success: false, error: 'Not authenticated' }
  const { data: quest } = await supabase.from('quests').select('id, dm_id').eq('id', questId).single()
  if (!quest || (quest as { dm_id: string }).dm_id !== user.id) return { success: false, error: 'Only the DM can manage the story thread' }
  return { success: true, userId: user.id }
}

async function sessionQuest(supabase: Supabase, sessionId: string): Promise<Fail | { success: true; questId: string; activeSceneId: string | null }> {
  if (!UUID_RE.test(sessionId)) return { success: false, error: 'Invalid session id' }
  const { data } = await supabase.from('quest_sessions').select('id, quest_id, active_scene_id').eq('id', sessionId).single()
  const row = data as { quest_id: string; active_scene_id: string | null } | null
  if (!row) return { success: false, error: 'Session not found' }
  return { success: true, questId: row.quest_id, activeSceneId: row.active_scene_id }
}

// ─── Script authoring ───────────────────────────────────

export interface QuestInkScript {
  source: string
  compiled: boolean
  updatedAt: string | null
}

export async function getQuestInk(questId: string): Promise<Fail | { success: true; script: QuestInkScript | null }> {
  const supabase = await createClient()
  const dm = await requireDm(supabase, questId)
  if (!dm.success) return dm

  const { data, error } = await supabase
    .from('quest_ink_scripts')
    .select('source, compiled, updated_at')
    .eq('quest_id', questId)
    .maybeSingle()
  if (isMissingTable(error)) return { success: false, error: MIGRATION_HINT }
  if (error) return { success: false, error: error.message }
  const row = data as { source: string; compiled: string | null; updated_at: string } | null
  return {
    success: true,
    script: row ? { source: row.source, compiled: !!row.compiled, updatedAt: row.updated_at } : null,
  }
}

export interface SaveInkResult {
  success: boolean
  error?: string
  /** True when the saved source compiled and is playable. */
  compiled?: boolean
  errors?: string[]
  warnings?: string[]
  todos?: string[]
}

/** Compile-check only — nothing is saved. */
export async function validateQuestInk(questId: string, source: string): Promise<SaveInkResult> {
  const supabase = await createClient()
  const dm = await requireDm(supabase, questId)
  if (!dm.success) return dm
  const result = compileInk(String(source ?? ''))
  return { success: true, compiled: result.ok, errors: result.errors, warnings: result.warnings, todos: result.todos }
}

/**
 * Saves the script even when it fails to compile (drafts are fine) but only
 * stores compiled JSON for valid scripts. Any edit invalidates in-flight runs.
 */
export async function saveQuestInk(questId: string, source: string): Promise<SaveInkResult> {
  const supabase = await createClient()
  const dm = await requireDm(supabase, questId)
  if (!dm.success) return dm
  const text = String(source ?? '')
  if (text.length > MAX_INK_SOURCE) return { success: false, error: `Script is too long (max ${MAX_INK_SOURCE.toLocaleString()} characters).` }

  const result = compileInk(text)
  const { error } = await supabase.from('quest_ink_scripts').upsert({
    quest_id: questId,
    source: text,
    compiled: result.ok ? result.json ?? null : null,
    updated_at: new Date().toISOString(),
  })
  if (isMissingTable(error)) return { success: false, error: MIGRATION_HINT }
  if (error) return { success: false, error: error.message }
  return { success: true, compiled: result.ok, errors: result.errors, warnings: result.warnings, todos: result.todos }
}

// ─── Live session runs ──────────────────────────────────

export interface SessionInkStatus {
  hasScript: boolean
  playable: boolean
  /** The script changed after this run started — restart required. */
  stale: boolean
  started: boolean
  current: InkView | null
}

async function loadRunContext(supabase: Supabase, sessionId: string) {
  const sq = await sessionQuest(supabase, sessionId)
  if (!sq.success) return sq
  const dm = await requireDm(supabase, sq.questId)
  if (!dm.success) return dm

  const [script, run] = await Promise.all([
    supabase.from('quest_ink_scripts').select('compiled, updated_at').eq('quest_id', sq.questId).maybeSingle(),
    supabase.from('quest_ink_runs').select('state, current, script_updated_at').eq('session_id', sessionId).maybeSingle(),
  ])
  if (isMissingTable(script.error) || isMissingTable(run.error)) return { success: false as const, error: MIGRATION_HINT }
  if (script.error || run.error) return { success: false as const, error: (script.error ?? run.error)!.message }

  return {
    success: true as const,
    userId: dm.userId,
    questId: sq.questId,
    activeSceneId: sq.activeSceneId,
    script: script.data as { compiled: string | null; updated_at: string } | null,
    run: run.data as { state: string; current: InkView; script_updated_at: string | null } | null,
  }
}

export async function getSessionInk(sessionId: string): Promise<Fail | { success: true; status: SessionInkStatus }> {
  const supabase = await createClient()
  const ctx = await loadRunContext(supabase, sessionId)
  if (!ctx.success) return ctx
  const stale = !!ctx.run && !!ctx.script && ctx.run.script_updated_at !== ctx.script.updated_at
  return {
    success: true,
    status: {
      hasScript: !!ctx.script,
      playable: !!ctx.script?.compiled,
      stale,
      started: !!ctx.run,
      current: ctx.run?.current ?? null,
    },
  }
}

/**
 * Start the thread (no choice) or pick `choiceIndex` from the current
 * passage. Posts the resulting passage to the session log, applies any
 * `# mood:<mood>` tag to the active scene, and saves the run.
 */
export async function advanceSessionInk(
  sessionId: string,
  opts: { choiceIndex?: number; announceChoices?: boolean } = {},
): Promise<Fail | { success: true; status: SessionInkStatus }> {
  const supabase = await createClient()
  const ctx = await loadRunContext(supabase, sessionId)
  if (!ctx.success) return ctx
  const script = ctx.script
  if (!script?.compiled) return { success: false, error: 'No playable script — write and save one first.' }
  const compiledJson = script.compiled
  const { run } = ctx
  if (run && run.script_updated_at !== script.updated_at) {
    return { success: false, error: 'The script changed since this thread started — restart it.' }
  }
  if (!run && opts.choiceIndex !== undefined) return { success: false, error: 'Start the thread before choosing.' }
  if (run && opts.choiceIndex === undefined) {
    return { success: false, error: run.current?.ended ? 'This thread has ended — restart to replay.' : 'Pick one of the choices to continue.' }
  }

  let step
  try {
    step = stepInk(compiledJson, { state: run?.state, choiceIndex: opts.choiceIndex })
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : 'Story step failed' }
  }

  const chosen = opts.choiceIndex !== undefined ? run?.current?.choices.find((c) => c.index === opts.choiceIndex)?.text : undefined
  const narration = step.lines.map((l) => l.text).filter(Boolean).join('\n\n')
  const tags = step.lines.flatMap((l) => l.tags)
  const base = { session_id: sessionId, quest_id: ctx.questId, sender_id: ctx.userId, visible_to: [] as string[] }

  const messages: Record<string, unknown>[] = []
  if (chosen) {
    messages.push({ ...base, message_type: 'system', content: `The path chosen: ${chosen}`, reference_data: { ink: true, kind: 'choice' } as Json })
  }
  if (narration) {
    messages.push({ ...base, message_type: 'narration', content: narration, reference_data: { ink: true, kind: 'passage', tags } as Json })
  }
  if (opts.announceChoices !== false && step.choices.length > 0) {
    messages.push({
      ...base,
      message_type: 'system',
      content: `Paths ahead: ${step.choices.map((c) => c.text).join(' · ')}`,
      reference_data: { ink: true, kind: 'choices' } as Json,
    })
  } else if (step.ended) {
    messages.push({ ...base, message_type: 'system', content: 'This thread of the story has ended.', reference_data: { ink: true, kind: 'end' } as Json })
  }

  const current: InkView = { lines: step.lines, choices: step.choices, ended: step.ended }
  const { error: saveError } = await supabase.from('quest_ink_runs').upsert({
    session_id: sessionId,
    quest_id: ctx.questId,
    state: step.state,
    current: current as unknown as Json,
    script_updated_at: script.updated_at,
    updated_at: new Date().toISOString(),
  })
  if (saveError) return { success: false, error: saveError.message }

  if (messages.length) {
    const { error } = await supabase.from('quest_messages').insert(messages as never)
    if (error) return { success: false, error: `Story advanced but posting to the log failed: ${error.message}` }
  }

  const mood = moodFromTags(step.lines)
  if (mood && mood in MOOD_THEMES && ctx.activeSceneId) {
    await supabase.from('quest_scenes').update({ mood: mood as SceneMood }).eq('id', ctx.activeSceneId).eq('quest_id', ctx.questId)
  }

  return { success: true, status: { hasScript: true, playable: true, stale: false, started: true, current } }
}

export async function resetSessionInk(sessionId: string): Promise<Fail | { success: true }> {
  const supabase = await createClient()
  const sq = await sessionQuest(supabase, sessionId)
  if (!sq.success) return sq
  const dm = await requireDm(supabase, sq.questId)
  if (!dm.success) return dm
  const { error } = await supabase.from('quest_ink_runs').delete().eq('session_id', sessionId)
  if (isMissingTable(error)) return { success: false, error: MIGRATION_HINT }
  if (error) return { success: false, error: error.message }
  return { success: true }
}
