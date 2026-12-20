import { beforeEach, describe, expect, it, vi } from 'vitest'

// In-memory stand-in for the Supabase query builder — only the chains the ink actions use.
type Row = Record<string, unknown>
const db: Record<string, Row[]> = {}
let currentUser: { id: string } | null = null

const KEYS: Record<string, string> = { quest_ink_scripts: 'quest_id', quest_ink_runs: 'session_id' }

function query(table: string) {
  const filters: [string, unknown][] = []
  let op: { kind: 'select' | 'update' | 'delete'; patch?: Row } = { kind: 'select' }
  const rows = () => (db[table] ??= []).filter((r) => filters.every(([k, v]) => r[k] === v))
  const builder = {
    select: () => builder,
    eq: (k: string, v: unknown) => { filters.push([k, v]); return builder },
    single: async () => ({ data: rows()[0] ?? null, error: rows()[0] ? null : { message: 'not found' } }),
    maybeSingle: async () => ({ data: rows()[0] ?? null, error: null }),
    upsert: async (row: Row) => {
      const key = KEYS[table]
      const list = (db[table] ??= [])
      const i = list.findIndex((r) => r[key] === row[key])
      if (i >= 0) list[i] = { ...list[i], ...row }
      else list.push(row)
      return { error: null }
    },
    insert: async (input: Row | Row[]) => { (db[table] ??= []).push(...(Array.isArray(input) ? input : [input])); return { error: null } },
    update: (patch: Row) => { op = { kind: 'update', patch }; return builder },
    delete: () => { op = { kind: 'delete' }; return builder },
    then: (resolve: (v: unknown) => void) => {
      if (op.kind === 'update') rows().forEach((r) => Object.assign(r, op.patch))
      if (op.kind === 'delete') db[table] = (db[table] ?? []).filter((r) => !rows().includes(r))
      resolve({ error: null })
    },
  }
  return builder
}

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: currentUser } }) },
    from: (table: string) => query(table),
  }),
}))

const { saveQuestInk, advanceSessionInk, getSessionInk, resetSessionInk, getQuestInk } = await import('@/lib/actions/quest-ink')

const QUEST = '11111111-1111-4111-8111-111111111111'
const SESSION = '22222222-2222-4222-8222-222222222222'
const SCENE = '33333333-3333-4333-8333-333333333333'
const DM = 'dm-user'

const SCRIPT = `The bell tolls. # mood:tense
* [Descend] You go down. -> END
* [Wait] You wait. -> END`

function messages() {
  return (db.quest_messages ?? []).map((m) => `${m.message_type}:${m.content}`)
}

beforeEach(() => {
  for (const k of Object.keys(db)) delete db[k]
  db.quests = [{ id: QUEST, dm_id: DM }]
  db.quest_sessions = [{ id: SESSION, quest_id: QUEST, active_scene_id: SCENE }]
  db.quest_scenes = [{ id: SCENE, quest_id: QUEST, mood: 'neutral' }]
  currentUser = { id: DM }
})

describe('quest ink actions', () => {
  it('blocks non-DMs from reading or saving the script', async () => {
    currentUser = { id: 'player' }
    expect(await getQuestInk(QUEST)).toMatchObject({ success: false })
    expect(await saveQuestInk(QUEST, SCRIPT)).toMatchObject({ success: false })
    expect(db.quest_ink_scripts ?? []).toHaveLength(0)
  })

  it('saves invalid scripts as drafts without compiled JSON', async () => {
    const res = await saveQuestInk(QUEST, 'Hello\n{oops')
    expect(res).toMatchObject({ success: true, compiled: false })
    expect(db.quest_ink_scripts[0].compiled).toBeNull()
    expect(await advanceSessionInk(SESSION)).toMatchObject({ success: false, error: expect.stringMatching(/No playable script/) })
  })

  it('starts, posts passage + choices, applies mood, then follows a choice to the end', async () => {
    expect(await saveQuestInk(QUEST, SCRIPT)).toMatchObject({ success: true, compiled: true })

    const start = await advanceSessionInk(SESSION)
    expect(start).toMatchObject({ success: true })
    expect(messages()).toEqual(['narration:The bell tolls.', 'system:Paths ahead: Descend · Wait'])
    expect(db.quest_scenes[0].mood).toBe('tense')

    expect(await advanceSessionInk(SESSION)).toMatchObject({ success: false, error: expect.stringMatching(/Pick one/) })

    const end = await advanceSessionInk(SESSION, { choiceIndex: 0 })
    expect(end).toMatchObject({ success: true, status: { current: { ended: true } } })
    expect(messages().slice(2)).toEqual([
      'system:The path chosen: Descend',
      'narration:You go down.',
      'system:This thread of the story has ended.',
    ])
  })

  it('can hide choices from players', async () => {
    await saveQuestInk(QUEST, SCRIPT)
    await advanceSessionInk(SESSION, { announceChoices: false })
    expect(messages()).toEqual(['narration:The bell tolls.'])
  })

  it('marks a run stale after the script is edited, and reset clears it', async () => {
    await saveQuestInk(QUEST, SCRIPT)
    await advanceSessionInk(SESSION)
    await new Promise((r) => setTimeout(r, 5))
    await saveQuestInk(QUEST, SCRIPT + '\n')

    const status = await getSessionInk(SESSION)
    expect(status).toMatchObject({ success: true, status: { stale: true, started: true } })
    expect(await advanceSessionInk(SESSION, { choiceIndex: 0 })).toMatchObject({ success: false, error: expect.stringMatching(/changed/) })

    expect(await resetSessionInk(SESSION)).toEqual({ success: true })
    expect(await getSessionInk(SESSION)).toMatchObject({ success: true, status: { started: false, stale: false } })
  })
})
