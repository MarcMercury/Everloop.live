import type { RegionId } from '@/lib/data/regions'
import type { PuzzleHint, PuzzleView } from './puzzles'
import type { AbilityKind, ClueKind, DayPhase, MissionKind, ShardPattern } from './types'

// Client-safe projection of a MissionSave. Never contains seeds or solutions.

export type MissionStatus = 'available' | 'waiting' | 'done' | 'rumor'

export interface PartyMemberView {
  region: RegionId
  regionName: string
  name: string
  epithet: string
  started: boolean
  active: boolean
  claimed: number
  total: number
  day: number
  location: string
  isDeck: boolean
  artKey: string
}

export interface PlaceView {
  name: string
  x: number
  z: number
  size: string
  discovered: boolean
  current: boolean
  minutes: number
  missions: number
}

export interface TopicView {
  id: string
  ask: string
  asked: boolean
  answer: string | null
  locked: boolean
}

export interface MissionCardView {
  id: string
  arc: string
  title: string
  kind: MissionKind
  at: string
  brief: string
  status: MissionStatus
  optional: boolean
  phases?: DayPhase[]
  callback?: string
  teaser?: string
  npc?: { id: string; name: string; role: string; artKey: string }
  topics?: TopicView[]
  search?: string
  puzzle?: { prompt: string; view: PuzzleView; hints: PuzzleHint[]; attempts: number }
  encounter?: { name: string; description: string; origin: string; artKey: string }
}

export interface ArcView {
  id: string
  index: number
  title: string
  hook: string
  pattern: ShardPattern
  shardName: string
  shard: string
  status: 'sealed' | 'locked' | 'active' | 'claimed'
  done: number
  total: number
  needs: string[]
  resonanceLayer: number
  resonance?: { layer: number; prompt: string; view: PuzzleView; hints: PuzzleHint[] }
  artKey: string
}

export interface CombatView {
  mission: string
  name: string
  hp: number
  maxHp: number
  ac: number
  intent: string
  turn: number
  guard: boolean
  advantage: boolean
  warded: boolean
  abilityReady: boolean
  abilityCooldown: number
  canExploit: string | null
  canParley: string | null
  log: string[]
  artKey: string
}

export interface JournalEntryView {
  id: string
  title: string
  kind: ClueKind
  text: string
  hint?: PuzzleHint
  region: RegionId
  regionName: string
  artKey: string | null
}

export interface MissionView {
  active: RegionId
  message: string
  shardsClaimed: number
  shardsTotal: number
  party: PartyMemberView[]
  region: {
    id: RegionId
    name: string
    sub: string
    color: string
    mapImage: string | null
    model3d: string | null
    ambience: string
    traveler: {
      name: string
      epithet: string
      bio: string
      abilityName: string
      ability: AbilityKind
      hp: number
      maxHp: number
      ac: number
      level: number
      isDeck: boolean
      deckId: string | null
      artKey: string
      portrait: string | null
    }
    clock: { day: number; phase: DayPhase; time: string }
    location: {
      name: string
      description: string
      category: string
      canRest: boolean
      canSwitch: boolean
      artKey: string
    }
    places: PlaceView[]
    missions: MissionCardView[]
    here: MissionCardView[]
    arcs: ArcView[]
    encounter: CombatView | null
    items: Array<{ id: string; name: string; description: string; count: number; use: string | null }>
  }
  journal: JournalEntryView[]
  echoes: string[]
}

export interface MissionEvent {
  kind: 'info' | 'clue' | 'solved' | 'failed' | 'combat' | 'victory' | 'defeat' | 'claim' | 'reveal' | 'echo'
  text: string
}
