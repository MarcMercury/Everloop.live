'use server'

import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { INDEX, REGION_ORDER } from '@/lib/missions/content'
import { loadCreature } from '@/lib/missions/creatures'
import { apply, buildView, newSave, type ApplyDeps } from '@/lib/missions/engine'
import { loadSave, storeSave } from '@/lib/missions/saves'
import { getMedia, missionAdmin } from '@/lib/missions/media'
import type { AbilityKind, CombatStats, MissionAction, MissionSave } from '@/lib/missions/types'
import type { MissionEvent, MissionView } from '@/lib/missions/view'

// ═══════════════════════════════════════════════════════════════
// Missions server actions. The save (which contains the puzzle seed) is read
// and written with the service role only; the browser receives a MissionView.
// ═══════════════════════════════════════════════════════════════

export interface DeckOption {
  id: string
  name: string
  race: string
  className: string
  level: number
  portrait: string | null
}

export interface MissionResult {
  ok: boolean
  view?: MissionView
  events?: MissionEvent[]
  art?: Record<string, string>
  deck?: DeckOption[]
  error?: string
}

const regionSchema = z.enum(REGION_ORDER as [string, ...string[]])
const id = z.string().min(1).max(120)

const actionSchema = z.discriminatedUnion('t', [
  z.object({ t: z.literal('switch'), region: regionSchema }),
  z.object({ t: z.literal('assign'), region: regionSchema, characterId: z.string().uuid().nullable() }),
  z.object({ t: z.literal('travel'), to: id }),
  z.object({ t: z.literal('talk'), mission: id, topic: id }),
  z.object({ t: z.literal('search'), mission: id }),
  z.object({ t: z.literal('solve'), mission: id, answer: z.unknown() }),
  z.object({ t: z.literal('engage'), mission: id }),
  z.object({ t: z.literal('fight'), move: z.string().regex(/^(attack|guard|ability|exploit|flee|parley|item:[a-z0-9-]+)$/) }),
  z.object({ t: z.literal('rest') }),
  z.object({ t: z.literal('wait') }),
  z.object({ t: z.literal('claim'), arc: id }),
  z.object({ t: z.literal('resonate'), arc: id, answer: z.unknown() }),
])

async function currentUser() {
  const supabase = await createClient()
  const { data } = await supabase.auth.getUser()
  return { supabase, user: data.user }
}

function artKeys(view: MissionView): string[] {
  const r = view.region
  return [
    ...view.party.map((p) => p.artKey),
    r.location.artKey,
    ...r.here.flatMap((m) => [m.npc?.artKey, m.encounter?.artKey]),
    r.encounter?.artKey,
    ...r.arcs.filter((a) => a.status === 'claimed').map((a) => a.artKey),
    ...view.journal.map((j) => j.artKey),
    ...r.places.filter((p) => p.discovered).map((p) => `scene:${r.id}:${p.name}`),
  ].filter((k): k is string => Boolean(k))
}

const CLASS_DIE: Record<string, number> = { barbarian: 12, fighter: 10, paladin: 10, ranger: 10, wizard: 6, sorcerer: 6 }
const CLASS_ABILITY: Record<string, AbilityKind> = {
  cleric: 'mend',
  druid: 'mend',
  bard: 'read',
  rogue: 'read',
  ranger: 'read',
  fighter: 'surge',
  barbarian: 'surge',
  paladin: 'surge',
  wizard: 'ward',
  sorcerer: 'ward',
  warlock: 'ward',
  monk: 'riposte',
}

interface DeckRow {
  id: string
  name: string
  race: string
  class: string
  level: number
  max_hp: number
  armor_class: number
  strength: number
  dexterity: number
  portrait_url: string | null
}

function deckStats(pc: DeckRow): CombatStats {
  const cls = (pc.class || '').toLowerCase()
  const mod = Math.floor((Math.max(pc.strength || 10, pc.dexterity || 10) - 10) / 2)
  const level = Math.max(1, Math.min(20, pc.level || 1))
  const prof = 2 + Math.floor((level - 1) / 4)
  return {
    level,
    maxHp: Math.max(8, pc.max_hp || 8),
    ac: Math.max(10, Math.min(22, pc.armor_class || 12)),
    attackBonus: prof + mod,
    damage: [1 + Math.floor(level / 5), CLASS_DIE[cls] ?? 8, Math.max(0, mod)],
    ability: CLASS_ABILITY[cls] ?? 'surge',
  }
}

async function deckOptions(supabase: Awaited<ReturnType<typeof createClient>>, userId: string): Promise<DeckOption[]> {
  const { data } = await supabase
    .from('player_characters')
    .select('id, name, race, class, level, portrait_url')
    .eq('user_id', userId)
    .order('updated_at', { ascending: false })
  return ((data ?? []) as unknown as DeckRow[]).map((pc) => ({
    id: pc.id,
    name: pc.name,
    race: pc.race,
    className: pc.class,
    level: pc.level,
    portrait: pc.portrait_url,
  }))
}

async function respond(save: MissionSave, extra: Partial<MissionResult> = {}): Promise<MissionResult> {
  const view = buildView(save)
  return { ok: true, view, art: await getMedia(artKeys(view)), ...extra }
}

export async function getMissionState(): Promise<MissionResult> {
  try {
    const { supabase, user } = await currentUser()
    if (!user) return { ok: false, error: 'Sign in to play Missions.' }
    const { save } = await loadSave(user.id)
    return respond(save, { deck: await deckOptions(supabase, user.id) })
  } catch (e) {
    return { ok: false, error: (e as Error).message }
  }
}

export async function missionAct(input: unknown): Promise<MissionResult> {
  const parsed = actionSchema.safeParse(input)
  if (!parsed.success) return { ok: false, error: 'That action is not understood.' }
  const action = parsed.data as MissionAction
  try {
    const { supabase, user } = await currentUser()
    if (!user) return { ok: false, error: 'Sign in to play Missions.' }
    const { save, version } = await loadSave(user.id)

    const deps: ApplyDeps = {}
    if (action.t === 'engage') {
      const spec = INDEX.missions.get(action.mission)?.value.encounter
      if (spec) deps.creature = await loadCreature(spec)
    }
    if (action.t === 'assign' && action.characterId) {
      const { data } = await supabase
        .from('player_characters')
        .select('id, name, race, class, level, max_hp, armor_class, strength, dexterity, portrait_url')
        .eq('id', action.characterId)
        .eq('user_id', user.id)
        .maybeSingle()
      const pc = data as unknown as DeckRow | null
      if (!pc) return { ok: false, error: 'That character is not in your Player Deck.' }
      deps.deck = { kind: 'deck', id: pc.id, name: pc.name, stats: deckStats(pc), portrait: pc.portrait_url }
    }

    const result = apply(save, action, deps)
    if (result.error) return respond(save, { ok: false, error: result.error })
    if (!(await storeSave(user.id, result.save, version))) {
      const fresh = await loadSave(user.id)
      return respond(fresh.save, { ok: false, error: 'Your journey moved on in another window. Showing the latest.' })
    }
    return respond(result.save, { events: result.events })
  } catch (e) {
    return { ok: false, error: (e as Error).message }
  }
}

export async function restartMissions(): Promise<MissionResult> {
  try {
    const { supabase, user } = await currentUser()
    if (!user) return { ok: false, error: 'Sign in to play Missions.' }
    const save = newSave(randomUUID())
    const { error } = await missionAdmin()
      .from('mission_saves')
      .upsert({ user_id: user.id, state: save, version: Date.now() % 1_000_000_000, updated_at: new Date().toISOString() })
    if (error) return { ok: false, error: error.message }
    return respond(save, { deck: await deckOptions(supabase, user.id) })
  } catch (e) {
    return { ok: false, error: (e as Error).message }
  }
}
