import { describe, expect, it } from 'vitest'
import { generateEncounters, everloopOrigin, type EncounterCandidate } from '@/lib/dnd-rules/encounter-generator'
import { crToXp, formatCr } from '@/lib/dnd-rules/encounters'
import { rollTreasure, raritiesForLevel } from '@/lib/dnd-rules/treasure'
import { searchRuleCorpus, type RuleEntry } from '@/lib/dnd-rules/rules-search'
import { describeChoice, slotsFromSpellcasting } from '@/lib/srd/choices'
import { parseChallengeRating } from '@/lib/open5e'

/** Deterministic LCG so generator output is reproducible. */
function seeded(seed = 42) {
  let s = seed
  return () => {
    s = (s * 1664525 + 1013904223) % 2 ** 32
    return s / 2 ** 32
  }
}

const mon = (key: string, cr: number, type = 'monstrosity'): EncounterCandidate => ({
  key, name: key, type, cr, xp: crToXp(cr), hp: 10, ac: 12,
})

const BESTIARY: EncounterCandidate[] = [
  mon('rat', 0, 'beast'), mon('goblin', 0.25, 'humanoid'), mon('zombie', 0.25, 'undead'),
  mon('ghoul', 1, 'undead'), mon('ogre', 2, 'giant'), mon('wight', 3, 'undead'),
  mon('troll', 5, 'giant'), mon('young-dragon', 7, 'dragon'),
]

describe('CR helpers', () => {
  it('round-trips fractional CRs between Open5E numbers and XP-table strings', () => {
    expect(formatCr(0.25)).toBe('1/4')
    expect(parseChallengeRating('1/8')).toBe(0.125)
    expect(crToXp(0.5)).toBe(100)
    expect(parseChallengeRating('abc')).toBeUndefined()
  })
})

describe('generateEncounters', () => {
  it('only returns encounters that land in the requested difficulty band', () => {
    const results = generateEncounters(BESTIARY, { levels: [3, 3, 3, 3], difficulty: 'hard', suggestions: 4, rng: seeded() })
    expect(results.length).toBeGreaterThan(0)
    for (const enc of results) expect(enc.assessment.difficulty).toBe('hard')
  })

  it('respects maxMonsters and returns distinct compositions', () => {
    const results = generateEncounters(BESTIARY, { levels: [2, 2, 2], difficulty: 'medium', maxMonsters: 3, suggestions: 5, rng: seeded(7) })
    const sigs = results.map((e) => e.monsters.map((m) => `${m.key}x${m.count}`).sort().join('|'))
    expect(new Set(sigs).size).toBe(sigs.length)
    for (const enc of results) expect(enc.monsters.reduce((s, m) => s + m.count, 0)).toBeLessThanOrEqual(3)
  })

  it('returns nothing when no candidate has XP', () => {
    expect(generateEncounters([mon('nothing', 99)], { levels: [1], difficulty: 'easy' })).toEqual([])
  })

  it('tags Everloop origins, treating humanoids as mortal foes', () => {
    expect(everloopOrigin('Undead')).toBe('echo_construct')
    expect(everloopOrigin('aberration')).toBe('pure_drift')
    expect(everloopOrigin('humanoid')).toBeNull()
  })
})

describe('rollTreasure', () => {
  const pools = {
    common: [{ key: 'c1', name: 'Candle' }],
    uncommon: [{ key: 'u1', name: 'Bag' }, { key: 'u2', name: 'Boots' }],
    rare: [] as { key: string; name: string }[],
  }

  it('never offers rarities above the party tier', () => {
    expect(raritiesForLevel(1)).toEqual(['common', 'uncommon'])
    expect(raritiesForLevel(5)).toContain('rare')
    expect(raritiesForLevel(5)).not.toContain('very-rare')
  })

  it('falls back to a lower rarity when the rolled pool is empty and never repeats items', () => {
    const picks = rollTreasure(pools, { level: 8, count: 3, rng: seeded(3) })
    expect(picks).toHaveLength(3)
    expect(new Set(picks.map((p) => p.item.key)).size).toBe(3)
    expect(picks.every((p) => p.rarity !== 'rare')).toBe(true)
  })
})

describe('searchRuleCorpus', () => {
  const corpus: RuleEntry[] = [
    { key: 'grappled', name: 'Grappled', kind: 'condition', source: 'srd-2014', desc: "A grappled creature's speed becomes 0." },
    { key: 'srd_attacking_grappling', name: 'Grappling', kind: 'rule', source: 'srd-2014', desc: 'When you want to grab a creature or wrestle with it, you can use the Attack action to make a special melee attack, a grapple.' },
    { key: 'srd-2024_combat_cover', name: 'Cover', kind: 'rule', source: 'srd-2024', desc: 'Walls, trees, creatures, and other obstacles can provide cover.' },
  ]

  it('matches word variants via stemming and ignores question filler', () => {
    const hits = searchRuleCorpus(corpus, 'how does grappling work')
    expect(hits.map((h) => h.key).sort()).toEqual(['grappled', 'srd_attacking_grappling'])
  })

  it('ranks entries covering more query tokens first and honours the source filter', () => {
    expect(searchRuleCorpus(corpus, 'grapple creature speed')[0].key).toBe('grappled')
    expect(searchRuleCorpus(corpus, 'cover', { source: 'srd-2014' })).toEqual([])
    expect(searchRuleCorpus(corpus, 'cover')[0].key).toBe('srd-2024_combat_cover')
    expect(searchRuleCorpus(corpus, 'teleportation')).toEqual([])
  })
})

describe('describeChoice', () => {
  it('flattens dnd5eapi option sets into readable strings', () => {
    expect(describeChoice({
      choose: 1, type: 'equipment', desc: '(a) a quarterstaff or (b) a dagger',
      from: { option_set_type: 'options_array', options: [
        { option_type: 'counted_reference', count: 1, of: { index: 'quarterstaff', name: 'Quarterstaff' } },
        { option_type: 'counted_reference', count: 20, of: { index: 'arrow', name: 'Arrow' } },
      ] },
    }).options).toEqual(['Quarterstaff', '20× Arrow'])

    expect(describeChoice({ choose: 2, type: 'languages', from: { option_set_type: 'resource_list', resource_list_url: '/api/2014/languages' } }).options)
      .toEqual(['any language'])
    expect(describeChoice({ choose: 1, type: 'equipment', from: { option_set_type: 'equipment_category', equipment_category: { index: 'holy-symbols', name: 'Holy Symbols', url: '' } } }).options)
      .toEqual(['any Holy Symbols'])
  })

  it('extracts spell slots only when the level grants any', () => {
    expect(slotsFromSpellcasting({ cantrips_known: 3, spell_slots_level_1: 2 })).toEqual([2, 0, 0, 0, 0, 0, 0, 0, 0])
    expect(slotsFromSpellcasting({ spell_slots_level_1: 0 })).toBeUndefined()
  })
})
