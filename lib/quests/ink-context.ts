import 'server-only'
import type { createClient } from '@/lib/supabase/server'
import type { InkView } from './ink-runtime'

type Supabase = Awaited<ReturnType<typeof createClient>>

/**
 * Prompt block describing the session's current authored ink beat so the AI
 * Co-DM improvises *within* the DM's story thread. Returns null when there is
 * no active thread (or the ink migration isn't applied). Caller must be the DM
 * — the ink tables are RLS-scoped to the quest's DM.
 */
export async function getInkBeatPrompt(supabase: Supabase, sessionId: string): Promise<string | null> {
  const { data, error } = await supabase
    .from('quest_ink_runs')
    .select('current')
    .eq('session_id', sessionId)
    .maybeSingle()
  if (error || !data) return null
  const current = (data as { current: InkView | null }).current
  if (!current?.lines?.length && !current?.choices?.length) return null

  const passage = (current.lines ?? []).map((l) => l.text).filter(Boolean).join(' ').slice(0, 1200)
  const choices = (current.choices ?? []).map((c) => `- ${c.text}`).join('\n')
  return `AUTHORED STORY THREAD (the DM's script — stay consistent with it):
Current passage: ${passage || '(none)'}
${current.ended
    ? 'The authored thread has ended; improvise an epilogue or new hooks.'
    : `Open paths the party may take:\n${choices}\nDo not resolve these choices for the players; narrate toward them.`}`
}
