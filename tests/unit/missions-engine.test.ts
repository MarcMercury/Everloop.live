import { describe, expect, test } from 'vitest'
import { autoplay } from '@/lib/missions/autoplay'
import { INDEX, REGION_ORDER } from '@/lib/missions/content'
import { apply, buildView, newSave, resonancePuzzle, scaleCreature } from '@/lib/missions/engine'
import { solvePuzzle } from '@/lib/missions/puzzles'

describe('missions engine', () => {
  test('a new journey starts with Nera at dawn in Drelmere', () => {
    const view = buildView(newSave('s1'))
    expect(view.active).toBe('bellroot')
    expect(view.region.location.name).toBe('Drelmere')
    expect(view.region.clock).toMatchObject({ day: 1, phase: 'dawn' })
    expect(view.shardsTotal).toBe(88)
  })

  test('the client view never carries the seed or puzzle solutions', () => {
    const save = newSave('super-secret-seed')
    const json = JSON.stringify(buildView(save))
    expect(json).not.toContain('super-secret-seed')
    expect(json).not.toContain('"solution"')
  })

  test('apply never mutates its input and rejects illegal actions without side effects', () => {
    const save = newSave('s2')
    const before = JSON.stringify(save)
    const r = apply(save, { t: 'travel', to: 'Lost Grove' })
    expect(r.error).toMatch(/not heard of/)
    expect(r.save).toBe(save)
    apply(save, { t: 'search', mission: 'bellroot-1-fare-box' })
    expect(JSON.stringify(save)).toBe(before)
  })

  test('travelers can only be switched where there is a roof and a fire', () => {
    let save = newSave('s3')
    const ok = apply(save, { t: 'switch', region: 'glass' })
    expect(ok.error).toBeUndefined()
    expect(ok.save.active).toBe('glass')
    expect(ok.save.regions.glass.started).toBe(true)
    // Walk Nera to an outpost, then try to switch away.
    save = apply(save, { t: 'search', mission: 'bellroot-1-fare-box' }).save
    const outpost = buildView(save).region.places.find((p) => p.discovered && p.size === 'outpost')
    if (outpost) {
      save = apply(save, { t: 'travel', to: outpost.name }).save
      expect(apply(save, { t: 'switch', region: 'glass' }).error).toMatch(/town, village or inn/)
    }
  })

  test('arcs gated on another region show what they need', () => {
    const view = buildView(newSave('s4'))
    const gated = INDEX.arcs.get('bellroot-3')!.value
    expect(gated.requires).toEqual([{ arc: 'luminous-1' }])
    // bellroot-3 is locked twice over: bellroot-2 is unclaimed and Iven has not claimed luminous-1.
    expect(view.region.arcs.find((a) => a.id === 'bellroot-3')?.status).not.toBe('active')
  })

  test('failing a Fray maze costs health', () => {
    let save = newSave('s5')
    const run = save.regions.bellroot
    for (const m of INDEX.arcs.get('bellroot-1')!.value.missions) {
      if (m.id !== 'bellroot-1-root-fray' && m.kind !== 'claim') run.missions[m.id] = { done: true, attempts: 0, topics: [] }
    }
    run.discovered.push('First Root Chamber')
    save = apply(save, { t: 'travel', to: 'First Root Chamber' }).save
    const hp = save.regions.bellroot.hp
    const r = apply(save, { t: 'solve', mission: 'bellroot-1-root-fray', answer: 'NNNN' })
    expect(r.events.some((e) => e.kind === 'failed')).toBe(true)
    expect(r.save.regions.bellroot.hp).toBe(hp - 2)
  })

  test('a claimed Shard resonates forever, each layer a new puzzle', () => {
    const save = newSave('s6')
    save.regions.bellroot.claimed.push('bellroot-1')
    const arc = INDEX.arcs.get('bellroot-1')!.value
    let s = save
    const seen = new Set<string>()
    for (let layer = 1; layer <= 4; layer++) {
      const { puzzle } = resonancePuzzle(s, arc)
      seen.add(JSON.stringify(puzzle.view))
      const r = apply(s, { t: 'resonate', arc: arc.id, answer: solvePuzzle(puzzle) })
      expect(r.error).toBeUndefined()
      s = r.save
      expect(s.resonance['bellroot-1']).toBe(layer)
    }
    expect(seen.size).toBe(4)
    expect(s.echoes).toHaveLength(4)
    expect(apply(s, { t: 'resonate', arc: arc.id, answer: null }).save.resonance['bellroot-1']).toBe(4)
  })

  test('SRD monsters are scaled down for a solo traveler', () => {
    const scaled = scaleCreature(
      { hp: 120, ac: 15, attackBonus: 6, damage: [4, 8, 4], moves: [] },
      { level: 3, maxHp: 32, ac: 14, attackBonus: 5, damage: [1, 8, 3], ability: 'read' },
    )
    const avg = scaled.damage[0] * ((scaled.damage[1] + 1) / 2) + scaled.damage[2]
    expect(avg).toBeLessThanOrEqual(32 * 0.22 + 0.01)
    expect(scaled.hp).toBeLessThanOrEqual(Math.round(7.5 * 7))
  })

  test('one journey can carry all eight travelers to their first Shard', () => {
    let save = newSave('grand-tour')
    for (const region of REGION_ORDER) {
      const run = autoplay(region, 'grand-tour', { save, arcs: 1 })
      expect(run.problem ?? 'ok', region).toBe('ok')
      save = run.save
    }
    const view = buildView(save)
    expect(view.shardsClaimed).toBe(8)
    // Clues found by one traveler are in everyone's journal (cross-region callbacks).
    expect(new Set(view.journal.map((j) => j.region)).size).toBe(8)
  })
})
