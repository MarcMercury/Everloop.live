import 'server-only'
import { listCreatureSummaries, listMagicItemSummaries, type Open5EScope, SRD_2014 } from '@/lib/open5e'
import {
  generateEncounters,
  MONSTER_LORE_PROMPTS,
  type EncounterCandidate,
  type GeneratedEncounter,
} from '@/lib/dnd-rules/encounter-generator'
import type { EncounterDifficulty } from '@/lib/dnd-rules/encounters'
import {
  raritiesForLevel,
  rollTreasure,
  type TreasurePick,
  type TreasureRarity,
} from '@/lib/dnd-rules/treasure'
import type { Open5EMagicItemSummary } from '@/lib/open5e'

export interface EncounterRequest {
  levels: number[]
  difficulty: EncounterDifficulty
  /** Open5E environment keys (any-of), e.g. ['swamp', 'ruins'] */
  environments?: string[]
  /** Creature type keys (any-of), e.g. ['undead', 'aberration'] */
  types?: string[]
  suggestions?: number
  maxMonsters?: number
  scope?: Open5EScope
}

export interface EncounterResponse {
  encounters: GeneratedEncounter[]
  candidatePool: number
  lorePrompts: readonly string[]
}

export async function buildEncounters(req: EncounterRequest): Promise<EncounterResponse> {
  const maxLevel = Math.max(...req.levels)
  // Anything above ~party level + 6 is never in-band for a 1–8 monster group.
  const crMax = Math.min(30, maxLevel + 6)
  const creatures = await listCreatureSummaries({ scope: req.scope ?? SRD_2014, crMax })

  const envs = new Set(req.environments ?? [])
  const types = new Set((req.types ?? []).map((t) => t.toLowerCase()))
  const candidates: EncounterCandidate[] = creatures
    .filter((c) => envs.size === 0 || c.environments?.some((e) => envs.has(e.key)))
    .filter((c) => types.size === 0 || types.has(c.type?.key))
    .map((c) => ({
      key: c.key,
      name: c.name,
      type: c.type?.key ?? 'unknown',
      cr: c.challenge_rating,
      xp: c.experience_points,
      hp: c.hit_points,
      ac: c.armor_class,
      dexMod: c.modifiers?.dexterity ?? 0,
      environments: c.environments?.map((e) => e.key) ?? [],
    }))

  return {
    encounters: generateEncounters(candidates, {
      levels: req.levels,
      difficulty: req.difficulty,
      suggestions: req.suggestions,
      maxMonsters: req.maxMonsters,
    }),
    candidatePool: candidates.length,
    lorePrompts: MONSTER_LORE_PROMPTS,
  }
}

export async function buildTreasure(req: {
  level: number
  count: number
  scope?: Open5EScope
}): Promise<TreasurePick<Open5EMagicItemSummary>[]> {
  const rarities = raritiesForLevel(req.level)
  const pools = Object.fromEntries(
    await Promise.all(
      rarities.map(async (rarity) => [rarity, await listMagicItemSummaries({ rarity, scope: req.scope })] as const),
    ),
  ) as Partial<Record<TreasureRarity, Open5EMagicItemSummary[]>>
  return rollTreasure(pools, { level: req.level, count: req.count })
}
