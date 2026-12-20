/**
 * Encounter generator — proposes monster groups that land in a target
 * difficulty band for a party, using the SRD XP-budget math in ./encounters.
 *
 * Pure: callers supply the candidate bestiary (e.g. from Open5E) and an RNG,
 * so results are deterministic under test.
 */

import {
  assessEncounter,
  type EncounterAssessment,
  type EncounterDifficulty,
} from './encounters'

export interface EncounterCandidate {
  key: string
  name: string
  /** Lower-case creature type key, e.g. `undead` */
  type: string
  cr: number
  xp: number
  hp: number
  ac: number
  dexMod?: number
  environments?: string[]
}

export type EncounterShape = 'solo' | 'pair' | 'leader_and_minions' | 'horde'

export interface GeneratedEncounterMonster {
  key: string
  name: string
  type: string
  cr: number
  xp: number
  hp: number
  ac: number
  dexMod: number
  count: number
  origin: EverloopMonsterOrigin | null
}

export interface GeneratedEncounter {
  shape: EncounterShape
  monsters: GeneratedEncounterMonster[]
  assessment: EncounterAssessment
}

export interface GenerateEncounterOptions {
  /** Character levels, one entry per PC. */
  levels: number[]
  difficulty: EncounterDifficulty
  /** Number of distinct suggestions to return (default 3). */
  suggestions?: number
  /** Cap on total monsters in one encounter (default 8). */
  maxMonsters?: number
  rng?: () => number
}

/**
 * Everloop origin archetypes for SRD creature types — a creative guide for
 * DMs, not an in-world label (see docs/agents/domain.md "Monsters and the Fray").
 * Humanoids are mortal foes, not Monsters, so they map to null.
 */
export type EverloopMonsterOrigin = 'pure_drift' | 'corrupted_reality' | 'echo_construct'

const ORIGIN_BY_TYPE: Record<string, EverloopMonsterOrigin> = {
  aberration: 'pure_drift',
  ooze: 'pure_drift',
  elemental: 'pure_drift',
  fiend: 'pure_drift',
  undead: 'echo_construct',
  construct: 'echo_construct',
  beast: 'corrupted_reality',
  monstrosity: 'corrupted_reality',
  plant: 'corrupted_reality',
  dragon: 'corrupted_reality',
  giant: 'corrupted_reality',
  fey: 'corrupted_reality',
  celestial: 'corrupted_reality',
}

export function everloopOrigin(type: string): EverloopMonsterOrigin | null {
  return ORIGIN_BY_TYPE[type.toLowerCase()] ?? null
}

/** The Core Monster Principle questions every encounter should answer. */
export const MONSTER_LORE_PROMPTS = [
  'What broke here? (Which Fray scar or Shard explains this reality tear?)',
  'What leaked through? (What part of the Drift took this shape?)',
  'What is it drawn to? (A Shard, a memory, a person, a place?)',
] as const

function shuffle<T>(items: T[], rng: () => number): T[] {
  const out = items.slice()
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

function toRow(c: EncounterCandidate, count: number): GeneratedEncounterMonster {
  return {
    key: c.key,
    name: c.name,
    type: c.type,
    cr: c.cr,
    xp: c.xp,
    hp: c.hp,
    ac: c.ac,
    dexMod: c.dexMod ?? 0,
    count,
    origin: everloopOrigin(c.type),
  }
}

function tryGroup(
  party: { levels: number[] },
  target: EncounterDifficulty,
  rows: GeneratedEncounterMonster[],
): GeneratedEncounter | null {
  const assessment = assessEncounter(party, rows.map((r) => ({ xp: r.xp, count: r.count })))
  return assessment.difficulty === target ? { shape: 'solo', monsters: rows, assessment } : null
}

/**
 * Returns up to `suggestions` encounters whose adjusted XP falls in the target
 * band, preferring a mix of shapes (solo, pair, leader + minions, horde).
 */
export function generateEncounters(
  candidates: EncounterCandidate[],
  opts: GenerateEncounterOptions,
): GeneratedEncounter[] {
  const rng = opts.rng ?? Math.random
  const want = Math.max(1, Math.min(10, opts.suggestions ?? 3))
  const maxMonsters = Math.max(1, Math.min(20, opts.maxMonsters ?? 8))
  const party = { levels: opts.levels.length ? opts.levels : [1] }
  const pool = shuffle(candidates.filter((c) => c.xp > 0), rng)
  if (pool.length === 0) return []

  const builders: Record<EncounterShape, () => GeneratedEncounter | null> = {
    solo: () => {
      for (const c of pool) {
        const hit = tryGroup(party, opts.difficulty, [toRow(c, 1)])
        if (hit) return { ...hit, shape: 'solo' }
      }
      return null
    },
    pair: () => {
      if (maxMonsters < 2) return null
      for (const c of pool) {
        const hit = tryGroup(party, opts.difficulty, [toRow(c, 2)])
        if (hit) return { ...hit, shape: 'pair' }
      }
      return null
    },
    leader_and_minions: () => {
      if (maxMonsters < 3) return null
      for (const leader of pool.slice(0, 60)) {
        const minions = pool.filter((m) => m.cr < leader.cr && m.key !== leader.key).slice(0, 20)
        for (const minion of minions) {
          for (let n = 2; n <= Math.min(6, maxMonsters - 1); n++) {
            const hit = tryGroup(party, opts.difficulty, [toRow(leader, 1), toRow(minion, n)])
            if (hit) return { ...hit, shape: 'leader_and_minions' }
          }
        }
      }
      return null
    },
    horde: () => {
      if (maxMonsters < 3) return null
      for (const c of pool) {
        for (let n = 3; n <= maxMonsters; n++) {
          const hit = tryGroup(party, opts.difficulty, [toRow(c, n)])
          if (hit) return { ...hit, shape: 'horde' }
        }
      }
      return null
    },
  }

  const results: GeneratedEncounter[] = []
  const seen = new Set<string>()
  const shapes = shuffle(Object.keys(builders) as EncounterShape[], rng)
  // Round-robin through shapes, reshuffling the pool each pass for variety.
  for (let pass = 0; pass < want * 2 && results.length < want; pass++) {
    for (const shape of shapes) {
      if (results.length >= want) break
      const enc = builders[shape]()
      if (!enc) continue
      const sig = enc.monsters.map((m) => `${m.key}x${m.count}`).sort().join('|')
      if (seen.has(sig)) continue
      seen.add(sig)
      results.push(enc)
    }
    const reshuffled = shuffle(pool, rng)
    pool.splice(0, pool.length, ...reshuffled)
  }
  return results
}
