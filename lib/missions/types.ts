import type { RegionId } from '@/lib/data/regions'
import type { VoicePresetKey } from '@/lib/elevenlabs'

// ═══════════════════════════════════════════════════════════════
// MISSIONS — content + save types
// Content is hand-authored (lib/missions/content). Saves are
// server-authoritative (mission_saves). Puzzle solutions never leave
// the server; the client only ever receives a MissionView.
// ═══════════════════════════════════════════════════════════════

/** How a Shard arc resolves (docs/agents/domain.md → Shard Narrative Patterns). */
export type ShardPattern = 'found' | 'revealed' | 'moved' | 'misunderstood' | 'used'

export type DayPhase = 'dawn' | 'day' | 'dusk' | 'night'

export type { VoicePresetKey }

export type PuzzleType =
  | 'sigil-dial'
  | 'bell-sequence'
  | 'map-bearing'
  | 'light-mirrors'
  | 'tide-dials'
  | 'glyph-cipher'
  | 'star-weave'
  | 'shard-mosaic'
  | 'fray-maze'

/** Abilities shared by canon protagonists and swapped-in Player Deck characters. */
export type AbilityKind = 'mend' | 'surge' | 'ward' | 'read' | 'riposte'

export interface CombatStats {
  level: number
  maxHp: number
  ac: number
  attackBonus: number
  /** e.g. [1, 8, 3] = 1d8+3 */
  damage: [number, number, number]
  ability: AbilityKind
}

export interface Protagonist {
  name: string
  /** Short epithet shown under the name, e.g. "Ferry pilot of Drelmere". */
  epithet: string
  bio: string
  voice: VoicePresetKey
  /** Visual description used for the AI portrait. */
  look: string
  /** Location name (must exist in the region directory) where play begins. */
  start: string
  stats: CombatStats
  abilityName: string
}

export interface Npc {
  id: string
  name: string
  role: string
  /** Location name where they can be found. */
  at: string
  /** 1–3 sentences: voice, manner, what they want. Fed to the AI as persona. */
  persona: string
  /** Visual description for the AI portrait. */
  look: string
  voice: VoicePresetKey
  /** Things the NPC will never say, even when asked freely (guards secrets). */
  guards?: string[]
}

export type ClueKind = 'testimony' | 'sketch' | 'object' | 'sound' | 'map-mark' | 'inscription' | 'echo'

export interface Clue {
  id: string
  title: string
  kind: ClueKind
  /**
   * Journal text. If `keyFor` is set, `{{hint}}` is replaced with the generated
   * hint text for that puzzle (unique per player).
   */
  text: string
  /** Puzzle mission whose hint this clue carries (callback mechanism). */
  keyFor?: string
  /** Which hint part (0-based) when a puzzle's key is split across several clues. */
  part?: number
  /** Optional visual for the journal (AI art). Keep it concrete and object-like. */
  art?: string
}

export interface Item {
  id: string
  name: string
  description: string
  /** Consumable combat effect. */
  use?: 'heal' | 'ward' | 'reveal'
}

export type Requirement =
  | { mission: string }
  | { clue: string }
  | { item: string }
  | { flag: string }
  | { phase: DayPhase[] }
  /** Another arc (any region) must be claimed — cross-region prerequisite. */
  | { arc: string }
  /** Hold at least N clues gathered in regions other than this one. */
  | { foreignClues: number }

export interface Reward {
  clues?: string[]
  items?: string[]
  flags?: string[]
  /** Location names revealed on the map. */
  reveal?: string[]
  /** Permanent max HP increase for this region's traveler. */
  maxHp?: number
}

export interface Topic {
  id: string
  /** What the player asks, e.g. "Ask about the dry boots". */
  ask: string
  /** The NPC's authored answer (AI may voice it; content is canonical). */
  answer: string
  requires?: Requirement[]
  reward?: Reward
  /** Completing this topic completes the owning talk mission. */
  completes?: boolean
}

export interface PuzzleSpec {
  type: PuzzleType
  /** 0–10. Arc 1 puzzles typically sit at 1–4. */
  difficulty: number
  /** Narrative framing shown above the puzzle. */
  prompt: string
  /** For map-bearing: landmark location names to measure from (≥ 2). */
  landmarks?: string[]
  /** For glyph-cipher: the plaintext phrase (letters and spaces only). */
  phrase?: string
}

export interface EncounterSpec {
  /** Open5E creature key, e.g. "srd_dire-wolf". Stats are fetched live. */
  creature: string
  /** Everloop name — what people here call it. */
  name: string
  /** How this thing is wrong. Monsters are Drift leaking through the Fray. */
  description: string
  origin: 'drift' | 'corrupted' | 'person'
  /** Fallback stats if Open5E is unreachable. */
  fallback: { hp: number; ac: number; attackBonus: number; damage: [number, number, number] }
  /** Holding this clue unlocks "Exploit weakness". */
  weakness?: { clue: string; label: string }
  /** For people: a talk option that ends the fight without violence. */
  parley?: { requires: Requirement[]; label: string; outcome: string }
}

export type MissionKind = 'talk' | 'search' | 'puzzle' | 'encounter' | 'fray' | 'journey' | 'claim'

export interface Mission {
  id: string
  title: string
  kind: MissionKind
  /** Location name where it happens. */
  at: string
  /** One or two sentences shown in the mission log. */
  brief: string
  requires?: Requirement[]
  /** Shown as a rumor while locked (otherwise locked missions are hidden). */
  teaser?: string
  optional?: boolean
  /** talk */
  npc?: string
  topics?: Topic[]
  /** search: the thing the player examines, e.g. "the dry boots on the jetty". */
  search?: { label: string; text: string }
  /** puzzle + fray */
  puzzle?: PuzzleSpec
  /** encounter */
  encounter?: EncounterSpec
  /** Narration on completion. */
  outcome: string
  reward?: Reward
  /** Narrative callback shown when the player holds `clue`. */
  callback?: { clue: string; text: string }
}

export interface ShardArc {
  id: string
  region: RegionId
  /** 1-based order within the region. */
  index: number
  title: string
  hook: string
  pattern: ShardPattern
  shardName: string
  /** What the Shard looks like / does here (also drives the 3D/art prompt). */
  shard: string
  requires?: Requirement[]
  /** Empty = sealed: arc exists in the 88-Shard skeleton but is not yet playable. */
  missions: Mission[]
  /** Signature puzzle type for endless Resonance layers after the claim. */
  resonance: PuzzleType
  /** Narration when the Shard is claimed. */
  finale: string
}

export interface RegionCampaign {
  region: RegionId
  protagonist: Protagonist
  /** Search query for ambient sound (Freesound). */
  ambience: string
  npcs: Npc[]
  items: Item[]
  clues: Clue[]
  arcs: ShardArc[]
}

// ─── Save state ─────────────────────────────────────────────────

export interface CombatState {
  mission: string
  name: string
  creature: string
  hp: number
  maxHp: number
  ac: number
  attackBonus: number
  damage: [number, number, number]
  /** Named attacks (from Open5E actions) used to telegraph intents. */
  moves: string[]
  /** Telegraphed next monster move. */
  intent: { label: string; mult: number }
  turn: number
  guard: boolean
  advantage: boolean
  abilityCooldown: number
  exploited: boolean
  warded: boolean
  log: string[]
}

export type CharacterChoice =
  | { kind: 'canon' }
  | { kind: 'deck'; id: string; name: string; stats: CombatStats; portrait: string | null }

export interface MissionProgress {
  done: boolean
  attempts: number
  topics: string[]
}

export interface RegionRun {
  started: boolean
  character: CharacterChoice
  location: string
  discovered: string[]
  /** Minutes since this traveler's first dawn. */
  clock: number
  hp: number
  bonusHp: number
  items: Record<string, number>
  missions: Record<string, MissionProgress>
  claimed: string[]
  flags: string[]
  encounter: CombatState | null
}

export interface MissionSave {
  v: 2
  seed: string
  active: RegionId
  /** Clue id → region it was found in. Shared across all travelers. */
  ledger: Record<string, RegionId>
  regions: Record<RegionId, RegionRun>
  /** Arc id → number of Resonance layers solved. */
  resonance: Record<string, number>
  echoes: string[]
  /** Last narration line. */
  message: string
}

export type FightMove = 'attack' | 'guard' | 'ability' | 'exploit' | 'flee' | 'parley' | `item:${string}`

export type MissionAction =
  | { t: 'switch'; region: RegionId }
  | { t: 'assign'; region: RegionId; characterId: string | null }
  | { t: 'travel'; to: string }
  | { t: 'talk'; mission: string; topic: string }
  | { t: 'search'; mission: string }
  | { t: 'solve'; mission: string; answer: unknown }
  | { t: 'engage'; mission: string }
  | { t: 'fight'; move: FightMove }
  | { t: 'rest' }
  | { t: 'wait' }
  | { t: 'claim'; arc: string }
  | { t: 'resonate'; arc: string; answer: unknown }
