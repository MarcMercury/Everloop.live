/**
 * Treasure helper — picks level-appropriate magic items.
 *
 * Rarity minimum levels, gp value bands, and per-tier weights are Everloop
 * pacing guidance aligned with common 5e practice — not a DMG treasure table.
 * Item data itself comes from Open5E (SRD).
 *
 * Pure: the caller fetches item pools per rarity and supplies an RNG.
 */

export type TreasureRarity = 'common' | 'uncommon' | 'rare' | 'very-rare' | 'legendary'

export const TREASURE_RARITIES: TreasureRarity[] = ['common', 'uncommon', 'rare', 'very-rare', 'legendary']

/** Lowest character level at which an item of this rarity is typically found. */
export const RARITY_MIN_LEVEL: Record<TreasureRarity, number> = {
  common: 1,
  uncommon: 1,
  rare: 5,
  'very-rare': 11,
  legendary: 17,
}

/** Approximate gp value band per rarity. `max: null` = open-ended. */
export const RARITY_VALUE_GP: Record<TreasureRarity, { min: number; max: number | null }> = {
  common: { min: 50, max: 100 },
  uncommon: { min: 101, max: 500 },
  rare: { min: 501, max: 5000 },
  'very-rare': { min: 5001, max: 50000 },
  legendary: { min: 50001, max: null },
}

export type Tier = 1 | 2 | 3 | 4

export function tierForLevel(level: number): Tier {
  if (level >= 17) return 4
  if (level >= 11) return 3
  if (level >= 5) return 2
  return 1
}

const TIER_WEIGHTS: Record<Tier, Partial<Record<TreasureRarity, number>>> = {
  1: { common: 55, uncommon: 45 },
  2: { common: 15, uncommon: 50, rare: 35 },
  3: { uncommon: 20, rare: 50, 'very-rare': 30 },
  4: { rare: 25, 'very-rare': 50, legendary: 25 },
}

/** Rarities that can appear at this party level. */
export function raritiesForLevel(level: number): TreasureRarity[] {
  const weights = TIER_WEIGHTS[tierForLevel(level)]
  return TREASURE_RARITIES.filter((r) => (weights[r] ?? 0) > 0 && RARITY_MIN_LEVEL[r] <= Math.max(1, level))
}

export function rollRarity(level: number, rng: () => number = Math.random): TreasureRarity {
  const allowed = raritiesForLevel(level)
  const weights = TIER_WEIGHTS[tierForLevel(level)]
  const total = allowed.reduce((s, r) => s + (weights[r] ?? 0), 0)
  let roll = rng() * total
  for (const r of allowed) {
    roll -= weights[r] ?? 0
    if (roll < 0) return r
  }
  return allowed[allowed.length - 1]
}

export interface TreasureItemCandidate {
  key: string
  name: string
  requires_attunement?: boolean
  category?: { name: string; key: string }
}

export interface TreasurePick<T extends TreasureItemCandidate = TreasureItemCandidate> {
  rarity: TreasureRarity
  item: T
  valueGp: { min: number; max: number | null }
}

/**
 * Draws `count` distinct items. If the rolled rarity's pool is empty, falls
 * back to the nearest lower rarity that has items.
 */
export function rollTreasure<T extends TreasureItemCandidate>(
  pools: Partial<Record<TreasureRarity, T[]>>,
  opts: { level: number; count: number; rng?: () => number },
): TreasurePick<T>[] {
  const rng = opts.rng ?? Math.random
  const used = new Set<string>()
  const picks: TreasurePick<T>[] = []
  const count = Math.max(0, Math.min(20, opts.count))

  for (let i = 0; i < count; i++) {
    const rolled = rollRarity(opts.level, rng)
    const order = TREASURE_RARITIES.slice(0, TREASURE_RARITIES.indexOf(rolled) + 1).reverse()
    for (const rarity of order) {
      const available = (pools[rarity] ?? []).filter((it) => !used.has(it.key))
      if (available.length === 0) continue
      const item = available[Math.floor(rng() * available.length)]
      used.add(item.key)
      picks.push({ rarity, item, valueGp: RARITY_VALUE_GP[rarity] })
      break
    }
  }
  return picks
}
