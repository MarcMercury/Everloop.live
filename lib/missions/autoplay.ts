import type { RegionId } from '@/lib/data/regions'
import { CAMPAIGNS, INDEX } from './content'
import { apply, buildView, dayOf, missionPuzzle, newSave } from './engine'
import { getPlace } from './geo'
import { solvePuzzle } from './puzzles'
import type { MissionAction, MissionSave } from './types'

// Plays a region's playable arcs with perfect puzzle answers and simple combat
// tactics. Used by tests (and content authors) to prove every arc can be
// finished: every mission is reachable, every key clue is obtainable, every
// fight is winnable, and no phase/requirement deadlocks exist.

export interface AutoplayResult {
  ok: boolean
  claimed: string[]
  steps: number
  days: number
  defeats: number
  problem?: string
  log: string[]
  save: MissionSave
}

export function autoplay(region: RegionId, seed = 'autoplay', opts: { arcs?: number; save?: MissionSave } = {}): AutoplayResult {
  let save = opts.save ?? newSave(seed)
  const log: string[] = []
  let defeats = 0
  const act = (action: MissionAction) => {
    const r = apply(save, action)
    if (r.error) throw new Error(`${JSON.stringify(action)} → ${r.error}`)
    if (r.events.some((e) => e.kind === 'defeat')) defeats++
    save = r.save
    log.push(`${action.t}${'mission' in action ? ' ' + action.mission : 'to' in action ? ' ' + action.to : ''}: ${save.message.slice(0, 90)}`)
  }
  const playable = CAMPAIGNS[region].arcs.filter((a) => a.missions.length).slice(0, opts.arcs ?? Infinity)
  const result = (ok: boolean, steps: number, problem?: string): AutoplayResult => ({
    ok,
    claimed: save.regions[region].claimed,
    steps,
    days: dayOf(save.regions[region].clock),
    defeats,
    problem,
    log,
    save,
  })

  try {
    if (save.active !== region) {
      // Travelers change hands only at a town, village or inn.
      const current = buildView(save).region
      if (!current.location.canSwitch) {
        const inn = current.places
          .filter((p) => p.discovered && ['city', 'town', 'village', 'tavern'].includes(p.size))
          .sort((a, b) => a.minutes - b.minutes)[0]
        if (inn) act({ t: 'travel', to: inn.name })
      }
      act({ t: 'switch', region })
    }
    for (let step = 0; step < 3000; step++) {
      const run = save.regions[region]
      if (playable.every((a) => run.claimed.includes(a.id))) return result(true, step)
      const view = buildView(save)

      if (view.region.encounter) {
        const e = view.region.encounter
        const hpLow = run.hp < view.region.traveler.maxHp * 0.4
        const move = e.canExploit
          ? 'exploit'
          : e.canParley
            ? 'parley'
            : hpLow && (run.items.salve ?? 0) > 0
              ? 'item:salve'
              : e.abilityReady
                ? 'ability'
                : /crushing/.test(e.intent)
                  ? 'guard'
                  : 'attack'
        act({ t: 'fight', move })
        continue
      }

      const claimable = playable.find((a) => {
        const claim = a.missions.find((m) => m.kind === 'claim')
        return claim && view.region.here.some((h) => h.id === claim.id && h.status === 'available')
      })
      if (claimable) {
        act({ t: 'claim', arc: claimable.id })
        continue
      }

      if (run.hp < view.region.traveler.maxHp * 0.6 && view.region.location.canRest) {
        act({ t: 'rest' })
        continue
      }

      const ready = view.region.here.find((h) => h.status === 'available' && h.kind !== 'claim')
      if (ready) {
        const mission = INDEX.missions.get(ready.id)!.value
        if (ready.kind === 'talk') {
          const topic = ready.topics?.filter((t) => !t.asked && !t.locked).sort((a, b) => {
            const ca = mission.topics!.find((t) => t.id === a.id)!.completes ? 1 : 0
            const cb = mission.topics!.find((t) => t.id === b.id)!.completes ? 1 : 0
            return ca - cb
          })[0]
          if (!topic) return result(false, step, `${ready.id}: no askable topic completes the conversation`)
          act({ t: 'talk', mission: ready.id, topic: topic.id })
        } else if (ready.kind === 'search' || ready.kind === 'journey') act({ t: 'search', mission: ready.id })
        else if (ready.kind === 'puzzle' || ready.kind === 'fray') {
          act({ t: 'solve', mission: ready.id, answer: solvePuzzle(missionPuzzle(save, region, mission)!) })
        } else if (ready.kind === 'encounter') act({ t: 'engage', mission: ready.id })
        continue
      }

      if (view.region.here.some((h) => h.status === 'waiting')) {
        act({ t: 'wait' })
        continue
      }

      // Head for the nearest open mission; explore toward it if it is not on the map yet.
      const open = view.region.missions.filter((m) => (m.status === 'available' || m.status === 'waiting') && m.kind !== 'claim')
      const claimMission = playable
        .map((a) => a.missions.find((m) => m.kind === 'claim')!)
        .find((m) => view.region.missions.some((v) => v.id === m.id && v.status === 'available'))
      const target = open[0]?.at ?? claimMission?.at
      if (!target) {
        const stuck = playable.find((a) => !run.claimed.includes(a.id))
        return result(false, step, `${stuck?.id}: nothing left to do — check requirements of: ${stuck?.missions
          .filter((m) => !run.missions[m.id]?.done)
          .map((m) => m.id)
          .join(', ')}`)
      }
      if (view.region.places.find((p) => p.name === target)?.discovered) {
        act({ t: 'travel', to: target })
        continue
      }
      const goal = getPlace(region, target)!
      const visitedKey = `explore:${target}`
      const frontier = view.region.places
        .filter((p) => p.discovered && !p.current && !log.includes(`${visitedKey}:${p.name}`))
        .sort((a, b) => Math.hypot(a.x - goal.x, a.z - goal.z) - Math.hypot(b.x - goal.x, b.z - goal.z))[0]
      if (!frontier) return result(false, step, `"${target}" can never be discovered — add a reveal reward that points there`)
      log.push(`${visitedKey}:${frontier.name}`)
      act({ t: 'travel', to: frontier.name })
    }
    return result(false, 3000, 'too many steps')
  } catch (e) {
    return result(false, -1, (e as Error).message)
  }
}
