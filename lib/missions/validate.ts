import { WORLD_LOCATIONS } from '@/lib/data/region-locations'
import type { RegionId } from '@/lib/data/regions'
import { CAMPAIGNS, COMMON_ITEMS, INDEX, REGION_ORDER, SHARD_COUNTS, SHARD_TOTAL } from './content'
import { getPlace } from './geo'
import { buildPuzzle, KEYED_PUZZLES } from './puzzles'
import type { Mission, Requirement, Reward } from './types'

// Static checks on hand-authored content. Run by tests/unit/missions-content.test.ts.
// Returns human-readable problems; an empty array means the content is sound.

export function validateContent(): string[] {
  const problems: string[] = []
  const ids = new Set<string>()
  const unique = (id: string, what: string) => {
    if (ids.has(id)) problems.push(`Duplicate id "${id}" (${what})`)
    ids.add(id)
  }
  const directory = (region: RegionId) =>
    WORLD_LOCATIONS.find((r) => r.id === region)?.categories.flatMap((c) => c.items) ?? []

  let arcTotal = 0
  for (const region of REGION_ORDER) {
    const c = CAMPAIGNS[region]
    const names = directory(region)
    const place = (name: string, where: string) => {
      if (!names.includes(name)) problems.push(`${where}: "${name}" is not a ${region} location`)
      else if (!getPlace(region, name)) problems.push(`${where}: "${name}" has no map position`)
    }
    if (c.region !== region) problems.push(`${region}: campaign.region is "${c.region}"`)
    place(c.protagonist.start, `${region} protagonist.start`)
    for (const n of c.npcs) {
      unique(n.id, 'npc')
      place(n.at, `npc ${n.id}`)
    }
    for (const i of c.items) unique(i.id, 'item')
    for (const cl of c.clues) unique(cl.id, 'clue')

    if (c.arcs.length !== SHARD_COUNTS[region]) problems.push(`${region}: ${c.arcs.length} arcs, expected ${SHARD_COUNTS[region]}`)
    arcTotal += c.arcs.length
    c.arcs.forEach((arc, i) => {
      unique(arc.id, 'arc')
      if (arc.region !== region) problems.push(`${arc.id}: region mismatch`)
      if (arc.index !== i + 1) problems.push(`${arc.id}: index ${arc.index}, expected ${i + 1}`)
      if (arc.id !== `${region}-${i + 1}`) problems.push(`${arc.id}: id should be ${region}-${i + 1}`)
      checkReqs(arc.requires, `${arc.id}.requires`)
      if (i === 0 && !arc.missions.length) problems.push(`${arc.id}: the first arc of every region must be playable`)
      if (!arc.missions.length) return
      const claims = arc.missions.filter((m) => m.kind === 'claim')
      if (claims.length !== 1) problems.push(`${arc.id}: needs exactly one claim mission`)
      for (const m of arc.missions) {
        unique(m.id, 'mission')
        if (!m.id.startsWith(`${arc.id}-`)) problems.push(`${m.id}: mission ids must start with "${arc.id}-"`)
        place(m.at, `mission ${m.id}`)
        checkMission(region, m)
      }
    })
  }
  if (arcTotal !== SHARD_TOTAL) problems.push(`Total arcs ${arcTotal}, expected ${SHARD_TOTAL}`)

  // Every clue must be obtainable, and every keyed clue must point at a real puzzle.
  const granted = new Set<string>()
  const collect = (r?: Reward) => r?.clues?.forEach((c) => granted.add(c))
  for (const { value: m } of INDEX.missions.values()) {
    collect(m.reward)
    m.topics?.forEach((t) => collect(t.reward))
  }
  for (const { value: clue } of INDEX.clues.values()) {
    if (!granted.has(clue.id)) problems.push(`clue ${clue.id} is never granted`)
    if (clue.keyFor) {
      const m = INDEX.missions.get(clue.keyFor)?.value
      if (!m?.puzzle) problems.push(`clue ${clue.id}: keyFor "${clue.keyFor}" is not a puzzle mission`)
      if (!clue.text.includes('{{hint}}')) problems.push(`clue ${clue.id}: keyed clues must include {{hint}}`)
    }
  }
  return problems

  function exists(req: Requirement): boolean {
    if ('mission' in req) return INDEX.missions.has(req.mission)
    if ('clue' in req) return INDEX.clues.has(req.clue)
    if ('item' in req) return INDEX.items.has(req.item) || COMMON_ITEMS.some((i) => i.id === req.item)
    if ('arc' in req) return INDEX.arcs.has(req.arc)
    return true
  }

  function checkReqs(reqs: Requirement[] | undefined, where: string) {
    for (const r of reqs ?? []) if (!exists(r)) problems.push(`${where}: unknown requirement ${JSON.stringify(r)}`)
  }

  function checkReward(region: RegionId, r: Reward | undefined, where: string) {
    for (const c of r?.clues ?? []) if (!INDEX.clues.has(c)) problems.push(`${where}: unknown clue ${c}`)
    for (const i of r?.items ?? []) if (!INDEX.items.has(i)) problems.push(`${where}: unknown item ${i}`)
    for (const p of r?.reveal ?? []) if (!directory(region).includes(p)) problems.push(`${where}: reveal "${p}" is not a ${region} location`)
  }

  function checkMission(region: RegionId, m: Mission) {
    checkReqs(m.requires, `${m.id}.requires`)
    checkReward(region, m.reward, m.id)
    if (m.callback && !INDEX.clues.has(m.callback.clue)) problems.push(`${m.id}: callback clue ${m.callback.clue} unknown`)
    if (m.kind === 'talk') {
      const npc = m.npc ? INDEX.npcs.get(m.npc)?.value : undefined
      if (!npc) problems.push(`${m.id}: talk mission needs a known npc`)
      else if (npc.at !== m.at) problems.push(`${m.id}: npc ${npc.id} is at "${npc.at}", mission is at "${m.at}"`)
      if (!m.topics?.some((t) => t.completes)) problems.push(`${m.id}: talk mission needs a topic with completes: true`)
      const topicIds = new Set<string>()
      for (const t of m.topics ?? []) {
        if (topicIds.has(t.id)) problems.push(`${m.id}: duplicate topic ${t.id}`)
        topicIds.add(t.id)
        checkReqs(t.requires, `${m.id}/${t.id}`)
        checkReward(region, t.reward, `${m.id}/${t.id}`)
      }
    }
    if (m.kind === 'search' && !m.search) problems.push(`${m.id}: search mission needs search {label, text}`)
    if ((m.kind === 'puzzle' || m.kind === 'fray') && !m.puzzle) problems.push(`${m.id}: needs a puzzle spec`)
    if (m.kind === 'fray' && m.puzzle && m.puzzle.type !== 'fray-maze') problems.push(`${m.id}: fray missions use fray-maze`)
    if (m.kind === 'encounter') {
      const e = m.encounter
      if (!e) problems.push(`${m.id}: needs an encounter spec`)
      else {
        if (!/^[a-z0-9-]+_[a-z0-9-]+$/.test(e.creature)) problems.push(`${m.id}: creature key "${e.creature}" should look like srd_dire-wolf`)
        if (e.weakness && !INDEX.clues.has(e.weakness.clue)) problems.push(`${m.id}: weakness clue unknown`)
        if (e.parley) checkReqs(e.parley.requires, `${m.id}.parley`)
      }
    }
    if (m.puzzle) {
      const p = m.puzzle
      if (p.type === 'map-bearing') {
        if ((p.landmarks?.length ?? 0) < 2) problems.push(`${m.id}: map-bearing needs ≥2 landmarks`)
        for (const l of p.landmarks ?? []) if (!getPlace(region, l)) problems.push(`${m.id}: landmark "${l}" has no map position`)
      }
      if (p.type === 'glyph-cipher' && (!p.phrase || !/^[A-Z ]+$/.test(p.phrase))) problems.push(`${m.id}: glyph-cipher needs an UPPERCASE phrase`)
      if (KEYED_PUZZLES.includes(p.type)) {
        let parts = 0
        try {
          const ctx = { landmarks: (p.landmarks ?? []).map((name) => ({ name, x: getPlace(region, name)?.x ?? 0, z: getPlace(region, name)?.z ?? 0 })) }
          parts = buildPuzzle('validate', m.id, p, ctx).hints.length
        } catch (e) {
          problems.push(`${m.id}: puzzle fails to generate (${(e as Error).message})`)
        }
        const keys = [...INDEX.clues.values()].filter(({ value }) => value.keyFor === m.id).map(({ value }) => value)
        for (let part = 0; part < parts; part++) {
          const clue = keys.find((k) => (k.part ?? 0) === part)
          if (!clue) problems.push(`${m.id}: no clue carries hint part ${part} (needs ${parts})`)
          else if (!m.requires?.some((r) => 'clue' in r && r.clue === clue.id))
            problems.push(`${m.id}: must require its key clue ${clue.id}`)
        }
      }
    }
  }
}
