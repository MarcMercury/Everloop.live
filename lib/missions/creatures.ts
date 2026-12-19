import 'server-only'
import { getCreature } from '@/lib/open5e'
import type { CreatureStats } from './engine'
import type { EncounterSpec } from './types'

interface Open5EAttack {
  to_hit_mod?: number | null
  damage_die_count?: number | null
  damage_die_type?: string | null
  damage_bonus?: number | null
}

/**
 * Live stat block for an encounter, mapped to the Missions combat model.
 * Falls back to the authored stats when Open5E is down or the key is unknown.
 */
export async function loadCreature(spec: EncounterSpec): Promise<CreatureStats> {
  const fallback: CreatureStats = { ...spec.fallback, moves: [] }
  try {
    const c = (await getCreature(spec.creature)) as unknown as {
      hit_points?: number
      armor_class?: number
      actions?: Array<{ name: string; attacks?: Open5EAttack[] }>
    }
    const attacks = (c.actions ?? []).filter((a) => a.attacks?.some((x) => x.damage_die_count && x.damage_die_type))
    const first = attacks[0]?.attacks?.find((x) => x.damage_die_count && x.damage_die_type)
    const die = Number(String(first?.damage_die_type ?? '').replace(/\D/g, ''))
    if (!c.hit_points || !c.armor_class || !first || !die) return fallback
    return {
      hp: c.hit_points,
      ac: c.armor_class,
      attackBonus: first.to_hit_mod ?? spec.fallback.attackBonus,
      damage: [first.damage_die_count ?? 1, die, first.damage_bonus ?? 0],
      moves: attacks.map((a) => a.name).slice(0, 3),
    }
  } catch {
    return fallback
  }
}
