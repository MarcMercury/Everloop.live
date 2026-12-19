import { LOCATION_DESCRIPTIONS } from '@/lib/data/location-descriptions'
import { getRegionById, type RegionId } from '@/lib/data/regions'
import { CAMPAIGNS, COMMON_ITEMS, INDEX, REGION_ORDER, SHARD_COUNTS, SHARD_TOTAL } from './content'
import { ECHO_CLOSINGS, ECHO_OPENINGS } from './content/echoes'
import { getPlace, getPlaces, neighbors, travelMinutes } from './geo'
import { buildPuzzle, checkPuzzle, PUZZLE_TYPES, type PuzzleContext, type PuzzleInstance } from './puzzles'
import { createRng, hashString, rollDice } from './rng'
import type {
  CharacterChoice,
  CombatState,
  CombatStats,
  DayPhase,
  EncounterSpec,
  FightMove,
  Mission,
  MissionAction,
  MissionSave,
  PuzzleType,
  RegionRun,
  Requirement,
  Reward,
  ShardArc,
} from './types'
import type { ArcView, CombatView, MissionCardView, MissionEvent, MissionStatus, MissionView } from './view'

// ═══════════════════════════════════════════════════════════════
// MISSIONS ENGINE — pure, deterministic, server-authoritative.
// apply() never mutates its input. Every random outcome is derived from
// (save.seed + context), so puzzles and rolls can be re-derived instead of
// stored, and solutions never need to reach the browser.
// ═══════════════════════════════════════════════════════════════

const START_CLOCK = 6 * 60
const DAY = 24 * 60
const REST_CATEGORIES = new Set(['Cities', 'Towns', 'Villages', 'Settlements', 'Taverns', 'Taverns / Armories'])

// ─── Time ──────────────────────────────────────────────────────

export function dayOf(clock: number): number {
  return Math.floor(clock / DAY) + 1
}

export function phaseOf(clock: number): DayPhase {
  const hour = (clock % DAY) / 60
  if (hour >= 5 && hour < 8) return 'dawn'
  if (hour >= 8 && hour < 17) return 'day'
  if (hour >= 17 && hour < 20) return 'dusk'
  return 'night'
}

function timeLabel(clock: number): string {
  const m = clock % DAY
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}

function nextDawn(clock: number): number {
  const today = Math.floor(clock / DAY) * DAY + START_CLOCK
  return clock < today ? today : today + DAY
}

// ─── Setup ─────────────────────────────────────────────────────

function newRun(): RegionRun {
  return {
    started: false,
    character: { kind: 'canon' },
    location: '',
    discovered: [],
    clock: START_CLOCK,
    hp: 0,
    bonusHp: 0,
    items: { salve: 1 },
    missions: {},
    claimed: [],
    flags: [],
    encounter: null,
  }
}

function startRun(save: MissionSave, region: RegionId) {
  const run = save.regions[region]
  const start = CAMPAIGNS[region].protagonist.start
  run.started = true
  run.location = start
  run.discovered = [...new Set([start, ...neighbors(region, start, 3)])]
  run.hp = statsFor(save, region).maxHp
}

export function newSave(seed: string): MissionSave {
  const regions = Object.fromEntries(REGION_ORDER.map((r) => [r, newRun()])) as Record<RegionId, RegionRun>
  const save: MissionSave = { v: 2, seed, active: REGION_ORDER[0], ledger: {}, regions, resonance: {}, echoes: [], message: '' }
  startRun(save, REGION_ORDER[0])
  const hero = CAMPAIGNS[REGION_ORDER[0]].protagonist
  save.message = `A ferry arrives with eight fares and no passengers. One ticket bears the name ${hero.name}. You step onto the bank at ${hero.start}.`
  return save
}

/** Upgrades or rejects stored JSON. Throws on anything that is not a v2 save. */
export function parseSave(raw: unknown): MissionSave {
  const s = raw as MissionSave
  if (!s || s.v !== 2 || typeof s.seed !== 'string' || !REGION_ORDER.includes(s.active)) throw new Error('Invalid mission save')
  for (const r of REGION_ORDER) {
    const run = s.regions?.[r]
    if (!run || typeof run.clock !== 'number' || !Array.isArray(run.discovered)) throw new Error('Invalid mission save')
  }
  return s
}

// ─── Stats ─────────────────────────────────────────────────────

export function statsFor(save: MissionSave, region: RegionId): CombatStats {
  const run = save.regions[region]
  const base = run.character.kind === 'deck' ? run.character.stats : CAMPAIGNS[region].protagonist.stats
  return { ...base, maxHp: base.maxHp + run.bonusHp }
}

// ─── Requirements & status ─────────────────────────────────────

function meetsOne(save: MissionSave, region: RegionId, req: Requirement): boolean {
  const run = save.regions[region]
  if ('mission' in req) {
    const m = INDEX.missions.get(req.mission)
    return Boolean(m && save.regions[m.region].missions[req.mission]?.done)
  }
  if ('clue' in req) return req.clue in save.ledger
  if ('item' in req) return (run.items[req.item] ?? 0) > 0
  if ('flag' in req) return REGION_ORDER.some((r) => save.regions[r].flags.includes(req.flag))
  if ('phase' in req) return req.phase.includes(phaseOf(run.clock))
  if ('arc' in req) {
    const a = INDEX.arcs.get(req.arc)
    return Boolean(a && save.regions[a.region].claimed.includes(req.arc))
  }
  if ('foreignClues' in req) return Object.values(save.ledger).filter((r) => r !== region).length >= req.foreignClues
  return false
}

export function meets(save: MissionSave, region: RegionId, reqs: Requirement[] | undefined, ignorePhase = false): boolean {
  return (reqs ?? []).every((r) => (ignorePhase && 'phase' in r) || meetsOne(save, region, r))
}

function describeRequirement(req: Requirement): string {
  if ('mission' in req) return `Complete “${INDEX.missions.get(req.mission)?.value.title ?? req.mission}”`
  if ('clue' in req) return `Hold the clue “${INDEX.clues.get(req.clue)?.value.title ?? req.clue}”`
  if ('item' in req) return `Carry ${INDEX.items.get(req.item)?.value.name ?? req.item}`
  if ('flag' in req) return 'Something must change first'
  if ('phase' in req) return `Only at ${req.phase.join(' or ')}`
  if ('arc' in req) {
    const a = INDEX.arcs.get(req.arc)
    return a ? `${CAMPAIGNS[a.region].protagonist.name} must first claim “${a.value.shardName}”` : 'Another Shard must be claimed'
  }
  return `Gather ${req.foreignClues} clues from other regions`
}

export function arcState(save: MissionSave, arc: ShardArc): ArcView['status'] {
  const run = save.regions[arc.region]
  if (run.claimed.includes(arc.id)) return 'claimed'
  if (!arc.missions.length) return 'sealed'
  const prev = CAMPAIGNS[arc.region].arcs.find((a) => a.index === arc.index - 1)
  if (prev && !run.claimed.includes(prev.id)) return 'locked'
  return meets(save, arc.region, arc.requires) ? 'active' : 'locked'
}

export function missionState(save: MissionSave, region: RegionId, mission: Mission, arc: ShardArc): MissionStatus | 'locked' {
  const run = save.regions[region]
  if (run.missions[mission.id]?.done) return 'done'
  if (arcState(save, arc) !== 'active') return 'locked'
  if (mission.kind === 'claim') {
    const open = arc.missions.some((m) => m.kind !== 'claim' && !m.optional && !run.missions[m.id]?.done)
    if (open) return mission.teaser ? 'rumor' : 'locked'
  }
  if (!meets(save, region, mission.requires, true)) return mission.teaser ? 'rumor' : 'locked'
  if (!meets(save, region, mission.requires)) return 'waiting'
  return 'available'
}

function activeMissions(save: MissionSave, region: RegionId): Array<{ mission: Mission; arc: ShardArc; status: MissionStatus | 'locked' }> {
  return CAMPAIGNS[region].arcs.flatMap((arc) => arc.missions.map((mission) => ({ mission, arc, status: missionState(save, region, mission, arc) })))
}

// ─── Puzzles ───────────────────────────────────────────────────

function puzzleContext(region: RegionId): PuzzleContext {
  return { landmarks: getPlaces(region).map(({ name, x, z }) => ({ name, x, z })) }
}

export function missionPuzzle(save: MissionSave, region: RegionId, mission: Mission): PuzzleInstance | null {
  if (!mission.puzzle) return null
  return buildPuzzle(save.seed, mission.id, mission.puzzle, puzzleContext(region))
}

export function resonanceSpec(arc: ShardArc, layer: number): { type: PuzzleType; difficulty: number } {
  // Every third layer borrows another puzzle family so the endless chain never settles.
  const type = layer % 3 === 0 ? PUZZLE_TYPES[(hashString(arc.id) + layer) % PUZZLE_TYPES.length] : arc.resonance
  return { type, difficulty: Math.min(10, 1 + Math.floor(layer * 0.75)) }
}

export function resonancePuzzle(save: MissionSave, arc: ShardArc): { layer: number; puzzle: PuzzleInstance } {
  const layer = (save.resonance[arc.id] ?? 0) + 1
  const spec = resonanceSpec(arc, layer)
  return { layer, puzzle: buildPuzzle(save.seed, `resonance:${arc.id}:${layer}`, spec, puzzleContext(arc.region)) }
}

// ─── Mutation helpers ──────────────────────────────────────────

interface Ctx {
  save: MissionSave
  region: RegionId
  run: RegionRun
  events: MissionEvent[]
}

function grant(ctx: Ctx, reward: Reward | undefined) {
  if (!reward) return
  for (const clue of reward.clues ?? []) {
    if (clue in ctx.save.ledger) continue
    ctx.save.ledger[clue] = ctx.region
    ctx.events.push({ kind: 'clue', text: `Journal: ${INDEX.clues.get(clue)?.value.title ?? clue}` })
  }
  for (const item of reward.items ?? []) {
    ctx.run.items[item] = (ctx.run.items[item] ?? 0) + 1
    ctx.events.push({ kind: 'info', text: `Gained ${INDEX.items.get(item)?.value.name ?? item}` })
  }
  for (const flag of reward.flags ?? []) if (!ctx.run.flags.includes(flag)) ctx.run.flags.push(flag)
  for (const place of reward.reveal ?? []) {
    if (ctx.run.discovered.includes(place)) continue
    ctx.run.discovered.push(place)
    ctx.events.push({ kind: 'reveal', text: `New place on your map: ${place}` })
  }
  if (reward.maxHp) {
    ctx.run.bonusHp += reward.maxHp
    ctx.run.hp += reward.maxHp
  }
}

function progress(run: RegionRun, id: string) {
  return (run.missions[id] ??= { done: false, attempts: 0, topics: [] })
}

function complete(ctx: Ctx, mission: Mission, text?: string) {
  progress(ctx.run, mission.id).done = true
  grant(ctx, mission.reward)
  const callback = mission.callback && mission.callback.clue in ctx.save.ledger ? ` ${mission.callback.text}` : ''
  ctx.save.message = (text ?? mission.outcome) + callback
  ctx.events.push({ kind: 'solved', text: `Mission complete: ${mission.title}` })
}

function arrive(ctx: Ctx) {
  for (const { mission, status } of activeMissions(ctx.save, ctx.region)) {
    if (mission.kind === 'journey' && mission.at === ctx.run.location && status === 'available') complete(ctx, mission)
  }
}

function canRest(region: RegionId, place: string): boolean {
  return getPlaces(region).some((p) => p.name === place && REST_CATEGORIES.has(p.category))
}

function defeat(ctx: Ctx, text: string) {
  const max = statsFor(ctx.save, ctx.region).maxHp
  ctx.run.encounter = null
  ctx.run.hp = Math.ceil(max / 2)
  ctx.run.location = CAMPAIGNS[ctx.region].protagonist.start
  ctx.run.clock += 8 * 60
  ctx.save.message = `${text} You wake hours later in ${ctx.run.location}, bandaged by strangers. Your journal is still in your coat.`
  ctx.events.push({ kind: 'defeat', text: 'You were overcome.' })
}

function findMission(ctx: Ctx, id: string, kinds: Mission['kind'][]): { mission: Mission; arc: ShardArc } | string {
  const entry = INDEX.missions.get(id)
  if (!entry || entry.region !== ctx.region || !kinds.includes(entry.value.kind)) return 'That trail does not lead here.'
  const status = missionState(ctx.save, ctx.region, entry.value, entry.arc!)
  if (status === 'done') return 'You have already done this.'
  if (status === 'waiting') return 'Not now. ' + describeRequirement(entry.value.requires!.find((r) => 'phase' in r)!)
  if (status !== 'available') return 'You are not ready for this yet.'
  if (entry.value.at !== ctx.run.location) return `That happens at ${entry.value.at}.`
  return { mission: entry.value, arc: entry.arc! }
}

// ─── Combat ────────────────────────────────────────────────────

export interface CreatureStats {
  hp: number
  ac: number
  attackBonus: number
  damage: [number, number, number]
  moves: string[]
}

function pickIntent(save: MissionSave, state: CombatState): CombatState['intent'] {
  const rng = createRng(save.seed, state.mission, 'intent', state.turn)
  const move = state.moves[state.turn % state.moves.length] ?? 'Strikes'
  if (state.turn % 3 === 2 || rng.chance(0.15)) return { label: `${move} — gathering for a crushing blow`, mult: 2 }
  if (rng.chance(0.2)) return { label: 'Circles, testing your guard', mult: 0.5 }
  return { label: move, mult: 1 }
}

/**
 * SRD stat blocks assume a party. Missions are solo, so blows are capped near a
 * fifth of the traveler's health and toughness near seven rounds of their damage.
 */
export function scaleCreature(base: CreatureStats, player: CombatStats): CreatureStats {
  const avg = ([n, d, b]: [number, number, number]) => (n * (d + 1)) / 2 + b
  const cap = player.maxHp * 0.22
  let damage = base.damage
  if (avg(damage) > cap) {
    const [n, d, b] = damage
    const bonus = Math.min(b, Math.floor(cap / 3))
    const count = Math.max(1, Math.floor((n * (cap - bonus)) / (avg([n, d, 0]) || 1)))
    damage = [count, d, bonus]
  }
  const hp = Math.min(base.hp, Math.round(avg(player.damage) * 7))
  return { ...base, hp, damage }
}

function startCombat(ctx: Ctx, mission: Mission, spec: EncounterSpec, stats: CreatureStats | undefined) {
  const base = scaleCreature(stats ?? { ...spec.fallback, moves: [] }, statsFor(ctx.save, ctx.region))
  const state: CombatState = {
    mission: mission.id,
    name: spec.name,
    creature: spec.creature,
    hp: base.hp,
    maxHp: base.hp,
    ac: base.ac,
    attackBonus: base.attackBonus,
    damage: base.damage,
    moves: base.moves.length ? base.moves.slice(0, 3) : ['Lunges', 'Rakes'],
    intent: { label: '', mult: 1 },
    turn: 0,
    guard: false,
    advantage: false,
    abilityCooldown: 0,
    exploited: false,
    warded: false,
    log: [spec.description],
  }
  state.intent = pickIntent(ctx.save, state)
  ctx.run.encounter = state
  progress(ctx.run, mission.id).attempts++
  ctx.save.message = `${spec.name} blocks the way.`
  ctx.events.push({ kind: 'combat', text: `${spec.name} attacks!` })
}

function attackRoll(rng: ReturnType<typeof createRng>, advantage: boolean): number {
  const a = rng.int(1, 20)
  return advantage ? Math.max(a, rng.int(1, 20)) : a
}

function fight(ctx: Ctx, move: FightMove) {
  const state = ctx.run.encounter!
  const entry = INDEX.missions.get(state.mission)!
  const spec = entry.value.encounter!
  const stats = statsFor(ctx.save, ctx.region)
  const attempts = ctx.run.missions[state.mission]?.attempts ?? 1
  const rng = createRng(ctx.save.seed, state.mission, attempts, state.turn, move)
  const log: string[] = []
  let dealt = 0

  const strike = (bonusDice = 0, advantage = state.advantage) => {
    const roll = attackRoll(rng, advantage)
    state.advantage = false
    if (roll !== 20 && (roll === 1 || roll + stats.attackBonus < state.ac)) {
      log.push(`You miss (${roll + stats.attackBonus} vs AC ${state.ac}).`)
      return
    }
    const [n, d, b] = stats.damage
    const dmg = rollDice(rng, [(n + bonusDice) * (roll === 20 ? 2 : 1), d, b])
    dealt += dmg
    log.push(roll === 20 ? `Critical hit — ${dmg} damage.` : `You hit for ${dmg}.`)
  }

  if (move === 'flee') {
    ctx.run.encounter = null
    ctx.run.clock += 30
    ctx.save.message = `You break away from ${state.name}. It will be waiting when you return.`
    return
  }
  if (move === 'parley') {
    if (!spec.parley || !meets(ctx.save, ctx.region, spec.parley.requires)) return void (ctx.save.message = 'They will not listen.')
    ctx.run.encounter = null
    complete(ctx, entry.value, spec.parley.outcome)
    ctx.events.push({ kind: 'victory', text: 'Resolved without bloodshed.' })
    return
  }
  if (move === 'attack') strike()
  else if (move === 'guard') {
    state.guard = true
    state.advantage = true
    log.push('You set your feet and watch for an opening.')
  } else if (move === 'ability') {
    if (state.abilityCooldown > 0) return void (ctx.save.message = 'You need a moment before you can do that again.')
    state.abilityCooldown = 3
    if (stats.ability === 'mend') {
      const heal = rollDice(rng, [1, 8, stats.level + 2])
      ctx.run.hp = Math.min(stats.maxHp, ctx.run.hp + heal)
      log.push(`You mend ${heal} health.`)
    } else if (stats.ability === 'surge') strike(1, true)
    else if (stats.ability === 'ward') {
      state.warded = true
      log.push('A ward settles over you. The next blow will not land.')
    } else if (stats.ability === 'read') {
      state.advantage = true
      state.guard = true
      log.push(`You read its rhythm: next it ${state.intent.label.toLowerCase()}.`)
    } else {
      state.guard = true
      strike(0, true)
    }
  } else if (move === 'exploit') {
    if (!spec.weakness || state.exploited || !(spec.weakness.clue in ctx.save.ledger)) return void (ctx.save.message = 'You do not know how to hurt it that way.')
    state.exploited = true
    const dmg = rollDice(rng, [3, 8, stats.level])
    dealt += dmg
    log.push(`${spec.weakness.label} — ${dmg} damage. It shrieks in a voice that is not its own.`)
  } else if (move.startsWith('item:')) {
    const id = move.slice(5)
    const item = INDEX.items.get(id)?.value
    if (!item?.use || !(ctx.run.items[id] > 0)) return void (ctx.save.message = 'You are not carrying that.')
    ctx.run.items[id]--
    if (item.use === 'heal') {
      const heal = rollDice(rng, [2, 4, 4])
      ctx.run.hp = Math.min(stats.maxHp, ctx.run.hp + heal)
      log.push(`${item.name}: +${heal} health.`)
    } else if (item.use === 'ward') {
      state.warded = true
      log.push(`${item.name}: the next blow turns aside.`)
    } else {
      state.advantage = true
      log.push(`${item.name}: its outline burns clear in the light.`)
    }
  }

  state.hp = Math.max(0, state.hp - dealt)
  if (state.hp === 0) {
    ctx.run.encounter = null
    ctx.run.clock += 20 + state.turn * 5
    complete(ctx, entry.value)
    ctx.events.push({ kind: 'victory', text: `${state.name} is undone.` })
    return
  }

  // Monster turn — telegraphed in advance so the player can answer it.
  const roll = rng.int(1, 20)
  if (state.warded) {
    state.warded = false
    log.push(`${state.name}: ${state.intent.label}. The ward takes it.`)
  } else if (roll !== 20 && (roll === 1 || roll + state.attackBonus < stats.ac)) {
    log.push(`${state.name}: ${state.intent.label}. It misses.`)
  } else {
    let dmg = Math.round(rollDice(rng, state.damage) * state.intent.mult * (roll === 20 ? 1.5 : 1))
    if (state.guard) dmg = Math.floor(dmg / 2)
    ctx.run.hp -= dmg
    log.push(`${state.name}: ${state.intent.label}. You take ${dmg}${state.guard ? ' (guarded)' : ''}.`)
  }
  state.guard = false
  state.turn++
  state.abilityCooldown = Math.max(0, state.abilityCooldown - 1)
  state.intent = pickIntent(ctx.save, state)
  state.log = [...log, ...state.log].slice(0, 12)
  ctx.save.message = log.join(' ')
  if (ctx.run.hp <= 0) defeat(ctx, `${state.name} brings you down.`)
}

// ─── apply ─────────────────────────────────────────────────────

export interface ApplyDeps {
  creature?: CreatureStats
  deck?: Extract<CharacterChoice, { kind: 'deck' }>
}

export interface ApplyResult {
  save: MissionSave
  events: MissionEvent[]
  error?: string
}

export function apply(input: MissionSave, action: MissionAction, deps: ApplyDeps = {}): ApplyResult {
  const save = structuredClone(input)
  const region = action.t === 'switch' || action.t === 'assign' ? action.region : save.active
  const run = save.regions[region]
  const ctx: Ctx = { save, region, run, events: [] }
  const fail = (error: string): ApplyResult => ({ save: input, events: [], error })

  if (!run.started && action.t !== 'switch') return fail('That traveler has not set out yet.')
  if (run.encounter && action.t !== 'fight') return fail('You are in the middle of a fight.')
  if (!run.encounter && action.t === 'fight') return fail('There is nothing to fight.')

  switch (action.t) {
    case 'switch': {
      if (!REGION_ORDER.includes(action.region)) return fail('Unknown region.')
      const current = save.regions[save.active]
      if (current.encounter) return fail('Finish the fight first.')
      if (action.region === save.active) return fail('You are already walking this road.')
      if (!canRest(save.active, current.location)) return fail('You can only change travelers where there is a roof and a fire — a town, village or inn.')
      if (!run.started) startRun(save, action.region)
      save.active = action.region
      const hero = run.character.kind === 'deck' ? run.character.name : CAMPAIGNS[action.region].protagonist.name
      save.message = `You take up ${hero}’s trail in ${run.location}, ${getRegionById(action.region)?.name}.`
      break
    }
    case 'assign': {
      if (!canRest(region, run.location)) return fail('Change who walks this road at a town, village or inn.')
      run.character = action.characterId && deps.deck ? deps.deck : { kind: 'canon' }
      run.hp = Math.min(run.hp, statsFor(save, region).maxHp)
      const name = run.character.kind === 'deck' ? run.character.name : CAMPAIGNS[region].protagonist.name
      save.message = `${name} now carries this region’s fare.`
      break
    }
    case 'travel': {
      const from = getPlace(region, run.location)
      const to = getPlace(region, action.to)
      if (!from || !to) return fail('That place is not on your map.')
      if (!run.discovered.includes(to.name)) return fail('You have not heard of that place yet.')
      if (to.name === run.location) return fail('You are already here.')
      const night = phaseOf(run.clock) === 'night'
      const minutes = Math.round(travelMinutes(from, to) * (night ? 1.5 : 1))
      run.clock += minutes
      run.location = to.name
      for (const n of neighbors(region, to.name, 3)) if (!run.discovered.includes(n)) run.discovered.push(n)
      const rng = createRng(save.seed, region, 'road', run.clock)
      let text = `You reach ${to.name} after ${Math.round(minutes / 6) / 10} hours on the road.`
      if (night && rng.chance(0.35)) {
        const loss = rng.int(1, 4)
        run.hp = Math.max(1, run.hp - loss)
        text += ` Something kept pace with you in the dark. You lose ${loss} health shaking it off.`
      } else if (rng.chance(0.08)) {
        run.items.salve = (run.items.salve ?? 0) + 1
        text += ' By the roadside you find riverleaf and grind a salve.'
      }
      save.message = text
      ctx.events.push({ kind: 'info', text: `Travelled to ${to.name}` })
      arrive(ctx)
      break
    }
    case 'talk': {
      const found = findMission(ctx, action.mission, ['talk'])
      if (typeof found === 'string') return fail(found)
      const topic = found.mission.topics?.find((t) => t.id === action.topic)
      if (!topic) return fail('They do not understand the question.')
      const p = progress(run, found.mission.id)
      if (p.topics.includes(topic.id)) return fail('You have already asked that.')
      if (!meets(save, region, topic.requires)) return fail('You do not know enough to ask that yet.')
      p.topics.push(topic.id)
      run.clock += 10
      grant(ctx, topic.reward)
      save.message = topic.answer
      if (topic.completes) complete(ctx, found.mission, `${topic.answer}\n\n${found.mission.outcome}`)
      break
    }
    case 'search': {
      const found = findMission(ctx, action.mission, ['search', 'journey'])
      if (typeof found === 'string') return fail(found)
      run.clock += 15
      complete(ctx, found.mission, `${found.mission.search?.text ?? ''}\n\n${found.mission.outcome}`.trim())
      break
    }
    case 'solve': {
      const found = findMission(ctx, action.mission, ['puzzle', 'fray'])
      if (typeof found === 'string') return fail(found)
      const puzzle = missionPuzzle(save, region, found.mission)!
      run.clock += 20
      const p = progress(run, found.mission.id)
      p.attempts++
      if (checkPuzzle(puzzle, action.answer)) {
        complete(ctx, found.mission)
      } else if (found.mission.kind === 'fray') {
        run.hp -= 2
        save.message = 'The Fray folds the path back on itself. You stagger out where you started, bleeding from the nose. (−2 health)'
        ctx.events.push({ kind: 'failed', text: 'The Fray turns you around.' })
        if (run.hp <= 0) defeat(ctx, 'The Fray empties you out.')
      } else {
        save.message = 'Nothing happens. Whatever you did, it was not quite right.'
        ctx.events.push({ kind: 'failed', text: 'Not yet.' })
      }
      break
    }
    case 'engage': {
      const found = findMission(ctx, action.mission, ['encounter'])
      if (typeof found === 'string') return fail(found)
      startCombat(ctx, found.mission, found.mission.encounter!, deps.creature)
      break
    }
    case 'fight':
      fight(ctx, action.move)
      break
    case 'rest': {
      if (!canRest(region, run.location)) return fail('There is nowhere safe to sleep here.')
      run.clock = nextDawn(run.clock)
      run.hp = statsFor(save, region).maxHp
      save.message = `You sleep in ${run.location} and wake at dawn on day ${dayOf(run.clock)}, whole again.`
      break
    }
    case 'wait': {
      run.clock += 120
      save.message = `Two hours pass in ${run.location}. It is now ${phaseOf(run.clock)}.`
      arrive(ctx)
      break
    }
    case 'claim': {
      const arc = INDEX.arcs.get(action.arc)
      if (!arc || arc.region !== region) return fail('That Shard is not in this region.')
      const claim = arc.value.missions.find((m) => m.kind === 'claim')
      if (!claim) return fail('That Shard cannot be claimed yet.')
      const found = findMission(ctx, claim.id, ['claim'])
      if (typeof found === 'string') return fail(found)
      run.claimed.push(arc.value.id)
      run.clock += 30
      complete(ctx, claim, `${claim.outcome}\n\n${arc.value.finale}`)
      run.bonusHp += 4
      run.hp = statsFor(save, region).maxHp
      ctx.events.push({ kind: 'claim', text: `${arc.value.shardName} claimed` })
      break
    }
    case 'resonate': {
      const arc = INDEX.arcs.get(action.arc)?.value
      if (!arc || arc.region !== region || !run.claimed.includes(arc.id)) return fail('That Shard does not answer you.')
      const { layer, puzzle } = resonancePuzzle(save, arc)
      run.clock += 20
      if (!checkPuzzle(puzzle, action.answer)) {
        save.message = 'The Shard dims. The pattern you traced was not the one it remembers.'
        ctx.events.push({ kind: 'failed', text: 'The resonance slips.' })
        break
      }
      save.resonance[arc.id] = layer
      const rng = createRng(save.seed, arc.id, 'echo', layer)
      const echo = `${rng.pick(ECHO_OPENINGS)} ${rng.pick(ECHO_CLOSINGS)}`
      save.echoes = [echo, ...save.echoes].slice(0, 200)
      if (layer % 5 === 0) {
        run.bonusHp += 1
        run.hp += 1
      }
      save.message = `Resonance layer ${layer} answers. ${echo}`
      ctx.events.push({ kind: 'echo', text: `Layer ${layer} of ${arc.shardName}` })
      break
    }
  }
  return { save, events: ctx.events }
}

// ─── View ──────────────────────────────────────────────────────

function hintsFor(save: MissionSave, mission: Mission, puzzle: PuzzleInstance) {
  return [...INDEX.clues.values()]
    .filter(({ value }) => value.keyFor === mission.id && value.id in save.ledger)
    .map(({ value }) => puzzle.hints[value.part ?? 0])
    .filter(Boolean)
}

function card(save: MissionSave, region: RegionId, mission: Mission, arc: ShardArc, status: MissionStatus, detail: boolean): MissionCardView {
  const run = save.regions[region]
  const p = run.missions[mission.id]
  const view: MissionCardView = {
    id: mission.id,
    arc: arc.id,
    title: mission.title,
    kind: mission.kind,
    at: mission.at,
    brief: status === 'rumor' ? (mission.teaser ?? mission.brief) : mission.brief,
    status,
    optional: Boolean(mission.optional),
  }
  const phase = mission.requires?.find((r): r is { phase: DayPhase[] } => 'phase' in r)
  if (phase) view.phases = phase.phase
  if (mission.callback && mission.callback.clue in save.ledger) view.callback = mission.callback.text
  if (!detail) return view
  if (mission.npc) {
    const npc = INDEX.npcs.get(mission.npc)?.value
    if (npc) view.npc = { id: npc.id, name: npc.name, role: npc.role, artKey: `npc:${npc.id}` }
    view.topics = (mission.topics ?? []).map((t) => {
      const asked = Boolean(p?.topics.includes(t.id))
      return { id: t.id, ask: t.ask, asked, answer: asked ? t.answer : null, locked: !asked && !meets(save, region, t.requires) }
    })
  }
  if (mission.search) view.search = mission.search.label
  if (mission.puzzle) {
    const puzzle = missionPuzzle(save, region, mission)!
    view.puzzle = { prompt: mission.puzzle.prompt, view: puzzle.view, hints: hintsFor(save, mission, puzzle), attempts: p?.attempts ?? 0 }
  }
  if (mission.encounter) {
    const e = mission.encounter
    view.encounter = { name: e.name, description: e.description, origin: e.origin, artKey: `foe:${mission.id}` }
  }
  return view
}

function combatView(save: MissionSave, region: RegionId, state: CombatState): CombatView {
  const spec = INDEX.missions.get(state.mission)!.value.encounter!
  return {
    mission: state.mission,
    name: state.name,
    hp: state.hp,
    maxHp: state.maxHp,
    ac: state.ac,
    intent: state.intent.label,
    turn: state.turn,
    guard: state.guard,
    advantage: state.advantage,
    warded: state.warded,
    abilityReady: state.abilityCooldown === 0,
    abilityCooldown: state.abilityCooldown,
    canExploit: spec.weakness && !state.exploited && spec.weakness.clue in save.ledger ? spec.weakness.label : null,
    canParley: spec.parley && meets(save, region, spec.parley.requires) ? spec.parley.label : null,
    log: state.log,
    artKey: `foe:${state.mission}`,
  }
}

export function buildView(save: MissionSave): MissionView {
  const region = save.active
  const run = save.regions[region]
  const campaign = CAMPAIGNS[region]
  const info = getRegionById(region)!
  const stats = statsFor(save, region)
  const all = activeMissions(save, region)
  const visible = all.filter((m): m is typeof m & { status: MissionStatus } => m.status !== 'locked')
  const here = visible.filter((m) => m.mission.at === run.location && m.status !== 'done' && m.status !== 'rumor')
  const place = getPlace(region, run.location)
  const hero = run.character.kind === 'deck' ? run.character : null

  const party = REGION_ORDER.map((r) => {
    const rr = save.regions[r]
    const c = CAMPAIGNS[r]
    return {
      region: r,
      regionName: getRegionById(r)?.name ?? r,
      name: rr.character.kind === 'deck' ? rr.character.name : c.protagonist.name,
      epithet: c.protagonist.epithet,
      started: rr.started,
      active: r === region,
      claimed: rr.claimed.length,
      total: SHARD_COUNTS[r],
      day: dayOf(rr.clock),
      location: rr.location,
      isDeck: rr.character.kind === 'deck',
      artKey: `hero:${r}`,
    }
  })

  const arcs: ArcView[] = campaign.arcs.map((arc) => {
    const status = arcState(save, arc)
    const required = arc.missions.filter((m) => !m.optional)
    const view: ArcView = {
      id: arc.id,
      index: arc.index,
      title: arc.title,
      hook: arc.hook,
      pattern: arc.pattern,
      shardName: status === 'claimed' || status === 'active' ? arc.shardName : 'An unnamed Shard',
      shard: status === 'claimed' ? arc.shard : '',
      status,
      done: required.filter((m) => run.missions[m.id]?.done).length,
      total: required.length,
      needs: status === 'locked' ? (arc.requires ?? []).filter((r) => !meetsOne(save, region, r)).map(describeRequirement) : [],
      resonanceLayer: save.resonance[arc.id] ?? 0,
      artKey: `shard:${arc.id}`,
    }
    if (status === 'claimed') {
      const { layer, puzzle } = resonancePuzzle(save, arc)
      view.resonance = {
        layer,
        prompt: 'The Shard remembers a shape. Trace it, and it will remember more.',
        view: puzzle.view,
        hints: puzzle.hints,
      }
    }
    return view
  })

  const journal = Object.entries(save.ledger).map(([id, from]) => {
    const clue = INDEX.clues.get(id)!.value
    let text = clue.text
    let hint
    if (clue.keyFor) {
      const m = INDEX.missions.get(clue.keyFor)
      const puzzle = m ? missionPuzzle(save, m.region, m.value) : null
      hint = puzzle?.hints[clue.part ?? 0]
      text = text.replace('{{hint}}', hint?.text ?? '')
    }
    return { id, title: clue.title, kind: clue.kind, text, hint, region: from, regionName: getRegionById(from)?.name ?? from, artKey: clue.art ? `clue:${id}` : null }
  })

  const mapMissionCount = new Map<string, number>()
  for (const m of visible) if (m.status === 'available' || m.status === 'waiting') mapMissionCount.set(m.mission.at, (mapMissionCount.get(m.mission.at) ?? 0) + 1)

  return {
    active: region,
    message: save.message,
    shardsClaimed: REGION_ORDER.reduce((n, r) => n + save.regions[r].claimed.length, 0),
    shardsTotal: SHARD_TOTAL,
    party,
    region: {
      id: region,
      name: info.name,
      sub: info.sub,
      color: info.color,
      mapImage: info.mapImage,
      model3d: info.model3dPath,
      ambience: campaign.ambience,
      traveler: {
        name: hero ? hero.name : campaign.protagonist.name,
        epithet: hero ? 'From your Player Deck' : campaign.protagonist.epithet,
        bio: hero ? '' : campaign.protagonist.bio,
        abilityName: hero ? abilityLabel(stats.ability) : campaign.protagonist.abilityName,
        ability: stats.ability,
        hp: run.hp,
        maxHp: stats.maxHp,
        ac: stats.ac,
        level: stats.level,
        isDeck: Boolean(hero),
        deckId: hero ? hero.id : null,
        artKey: `hero:${region}`,
        portrait: hero ? hero.portrait : null,
      },
      clock: { day: dayOf(run.clock), phase: phaseOf(run.clock), time: timeLabel(run.clock) },
      location: {
        name: run.location,
        description: LOCATION_DESCRIPTIONS[run.location] ?? '',
        category: place?.category ?? '',
        canRest: canRest(region, run.location),
        canSwitch: canRest(region, run.location) && !run.encounter,
        artKey: `scene:${region}:${run.location}`,
      },
      places: getPlaces(region).map((p) => ({
        name: p.name,
        x: p.x,
        z: p.z,
        size: p.size,
        discovered: run.discovered.includes(p.name),
        current: p.name === run.location,
        minutes: place ? travelMinutes(place, p) : 0,
        missions: run.discovered.includes(p.name) ? (mapMissionCount.get(p.name) ?? 0) : 0,
      })),
      missions: visible.map((m) => card(save, region, m.mission, m.arc, m.status, false)),
      here: here.map((m) => card(save, region, m.mission, m.arc, m.status, true)),
      arcs,
      encounter: run.encounter ? combatView(save, region, run.encounter) : null,
      items: Object.entries(run.items)
        .filter(([, n]) => n > 0)
        .map(([id, count]) => {
          const item = INDEX.items.get(id)?.value ?? COMMON_ITEMS.find((i) => i.id === id)
          return { id, name: item?.name ?? id, description: item?.description ?? '', count, use: item?.use ?? null }
        }),
    },
    journal,
    echoes: save.echoes.slice(0, 50),
  }
}

export function abilityLabel(ability: CombatStats['ability']): string {
  return { mend: 'Mend', surge: 'Surge', ward: 'Ward', read: 'Read the Foe', riposte: 'Riposte' }[ability]
}
