/**
 * Normalizes dnd5eapi "Choice" objects (choose N from options) into flat,
 * human-readable lists for character-builder UIs and AI prompts.
 */
import type { DndChoice, DndScorePrerequisite } from '@/lib/dnd5e-api'

export interface ChoiceSummary {
  desc: string | null
  choose: number
  options: string[]
}

type Ref = { index?: string; name?: string }
type RawOption = Record<string, unknown>

function refName(v: unknown): string {
  return (v as Ref | undefined)?.name ?? (v as Ref | undefined)?.index ?? '?'
}

export function describeOption(opt: RawOption): string {
  switch (opt.option_type) {
    case 'reference':
      return refName(opt.item).replace(/^Skill: /, '')
    case 'counted_reference': {
      const count = Number(opt.count ?? 1)
      const name = refName(opt.of)
      return count > 1 ? `${count}× ${name}` : name
    }
    case 'string':
      return String(opt.string ?? '')
    case 'ideal':
      return String(opt.desc ?? '')
    case 'ability_bonus':
      return `${refName(opt.ability_score)} +${opt.bonus}`
    case 'score_prerequisite':
      return `${refName(opt.ability_score)} ${opt.minimum_score}+`
    case 'choice': {
      const inner = opt.choice as DndChoice | undefined
      if (!inner) return '?'
      return inner.desc ?? `choose ${inner.choose}: ${describeChoice(inner).options.join(' / ')}`
    }
    case 'multiple':
      return ((opt.items as RawOption[] | undefined) ?? []).map(describeOption).join(' + ')
    default:
      return refName(opt.item ?? opt.of)
  }
}

export function describeChoice(choice: DndChoice): ChoiceSummary {
  const from = choice.from ?? { option_set_type: 'unknown' }
  let options: string[]
  if (from.option_set_type === 'equipment_category' && from.equipment_category) {
    options = [`any ${from.equipment_category.name}`]
  } else if (from.option_set_type === 'resource_list' && from.resource_list_url) {
    const resource = from.resource_list_url.split('/').filter(Boolean).pop() ?? 'option'
    options = [`any ${resource.replace(/s$/, '').replace(/-/g, ' ')}`]
  } else {
    options = (from.options ?? []).map(describeOption).filter(Boolean)
  }
  return { desc: choice.desc ?? null, choose: choice.choose, options }
}

export function describeScorePrereq(p: DndScorePrerequisite): string {
  return `${p.ability_score.name} ${p.minimum_score}+`
}

/**
 * `{ spell_slots_level_1: 2, …, spell_slots_level_9: 0 }` → `[2,0,…]`.
 * Returns undefined when the level grants no slots at all.
 */
export function slotsFromSpellcasting(sc: Record<string, number> | undefined): number[] | undefined {
  if (!sc) return undefined
  const slots = Array.from({ length: 9 }, (_, i) => Number(sc[`spell_slots_level_${i + 1}`] ?? 0))
  return slots.some((n) => n > 0) ? slots : undefined
}
