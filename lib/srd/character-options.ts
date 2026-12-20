import 'server-only'
import * as dnd from '@/lib/dnd5e-api'
import { describeChoice, describeScorePrereq, slotsFromSpellcasting, type ChoiceSummary } from './choices'

// ─── Shapes returned to callers ─────────────────────────

export interface ClassLevelSummary {
  level: number
  profBonus: number
  features: string[]
  abilityScoreImprovement: boolean
  /** Index 0 = 1st-level slots … index 8 = 9th-level slots. */
  spellSlots?: number[]
  cantripsKnown?: number
  spellsKnown?: number
}

export interface ClassOptions {
  index: string
  name: string
  hitDie: number
  hpAtFirstLevel: string
  hpPerLevel: string
  savingThrows: string[]
  proficiencies: string[]
  proficiencyChoices: ChoiceSummary[]
  startingEquipment: string[]
  startingEquipmentChoices: ChoiceSummary[]
  spellcastingAbility: string | null
  multiclassPrerequisites: string[]
  subclasses: { index: string; name: string }[]
  progression: ClassLevelSummary[]
}

export interface TraitSummary {
  index: string
  name: string
  desc: string
}

export interface RaceOptions {
  index: string
  name: string
  speed: number
  size: string
  abilityBonuses: string[]
  abilityBonusChoice: ChoiceSummary | null
  languages: string[]
  languageChoice: ChoiceSummary | null
  traits: TraitSummary[]
  subraces: { index: string; name: string }[]
  flavor: { age: string; alignment: string; size: string; languages: string }
}

export interface SubraceOptions {
  index: string
  name: string
  race: string
  desc: string
  abilityBonuses: string[]
  traits: TraitSummary[]
}

export interface BackgroundOptions {
  index: string
  name: string
  proficiencies: string[]
  languageChoice: ChoiceSummary | null
  startingEquipment: string[]
  startingEquipmentChoices: ChoiceSummary[]
  startingGold: string | null
  feature: { name: string; desc: string }
  personality: {
    traits: ChoiceSummary
    ideals: ChoiceSummary
    bonds: ChoiceSummary
    flaws: ChoiceSummary
  }
}

export interface CharacterOptionsCatalog {
  classes: { index: string; name: string }[]
  races: { index: string; name: string }[]
  backgrounds: { index: string; name: string }[]
  feats: { index: string; name: string }[]
  note: string
}

// ─── Loaders ────────────────────────────────────────────

const refs = (list: dnd.ApiReference[] = []) => list.map((r) => ({ index: r.index, name: r.name }))
const bonusLabel = (b: dnd.DndAbilityBonus) => `${b.ability_score.name} +${b.bonus}`

async function loadTraits(list: dnd.ApiReference[]): Promise<TraitSummary[]> {
  const traits = await Promise.all(list.map((t) => dnd.getTrait(t.index).catch(() => null)))
  return list.map((ref, i) => ({
    index: ref.index,
    name: ref.name,
    desc: traits[i]?.desc.join('\n\n') ?? '',
  }))
}

export async function getCatalog(): Promise<CharacterOptionsCatalog> {
  const [classes, races, backgrounds, feats] = await Promise.all([
    dnd.listClasses(),
    dnd.listRaces(),
    dnd.listBackgrounds(),
    dnd.listFeats(),
  ])
  return {
    classes: refs(classes.results),
    races: refs(races.results),
    backgrounds: refs(backgrounds.results),
    feats: refs(feats.results),
    note: 'SRD 5.1 content only. Everloop canon races/classes live in lib/data; wider OGL options are available via /api/open5e (species, backgrounds, feats).',
  }
}

export async function getClassOptions(index: string, level = 1): Promise<ClassOptions> {
  const [cls, levels] = await Promise.all([dnd.getClass(index), dnd.getClassLevels(index)])
  const maxLevel = Math.max(1, Math.min(20, level))
  const avgHp = cls.hit_die / 2 + 1

  const progression = levels
    .filter((l) => !l.subclass && l.level <= maxLevel)
    .sort((a, b) => a.level - b.level)
    .map<ClassLevelSummary>((l) => {
      const slots = slotsFromSpellcasting(l.spellcasting)
      return {
        level: l.level,
        profBonus: l.prof_bonus,
        features: l.features.map((f) => f.name),
        abilityScoreImprovement: l.features.some((f) => f.index.includes('ability-score-improvement')),
        ...(slots ? { spellSlots: slots } : {}),
        ...(l.spellcasting?.cantrips_known !== undefined ? { cantripsKnown: l.spellcasting.cantrips_known } : {}),
        ...(l.spellcasting?.spells_known !== undefined ? { spellsKnown: l.spellcasting.spells_known } : {}),
      }
    })

  const mc = cls.multi_classing
  const multiclassPrerequisites = [
    ...(mc?.prerequisites ?? []).map(describeScorePrereq),
    ...(mc?.prerequisite_options ? [describeChoice(mc.prerequisite_options).options.join(' or ')] : []),
  ]

  return {
    index: cls.index,
    name: cls.name,
    hitDie: cls.hit_die,
    hpAtFirstLevel: `${cls.hit_die} + CON modifier`,
    hpPerLevel: `1d${cls.hit_die} (or ${avgHp}) + CON modifier`,
    savingThrows: cls.saving_throws.map((s) => s.name),
    proficiencies: cls.proficiencies.map((p) => p.name),
    proficiencyChoices: (cls.proficiency_choices ?? []).map(describeChoice),
    startingEquipment: (cls.starting_equipment ?? []).map((e) => (e.quantity > 1 ? `${e.quantity}× ${e.equipment.name}` : e.equipment.name)),
    startingEquipmentChoices: (cls.starting_equipment_options ?? []).map(describeChoice),
    spellcastingAbility: cls.spellcasting?.spellcasting_ability.name ?? null,
    multiclassPrerequisites,
    subclasses: refs(cls.subclasses),
    progression,
  }
}

export async function getRaceOptions(index: string): Promise<RaceOptions> {
  const race = await dnd.getRace(index)
  return {
    index: race.index,
    name: race.name,
    speed: race.speed,
    size: race.size,
    abilityBonuses: race.ability_bonuses.map(bonusLabel),
    abilityBonusChoice: race.ability_bonus_options ? describeChoice(race.ability_bonus_options) : null,
    languages: race.languages.map((l) => l.name),
    languageChoice: race.language_options ? describeChoice(race.language_options) : null,
    traits: await loadTraits(race.traits),
    subraces: refs(race.subraces),
    flavor: { age: race.age, alignment: race.alignment, size: race.size_description, languages: race.language_desc },
  }
}

export async function getSubraceOptions(index: string): Promise<SubraceOptions> {
  const sub = await dnd.getSubrace(index)
  return {
    index: sub.index,
    name: sub.name,
    race: sub.race.index,
    desc: sub.desc,
    abilityBonuses: sub.ability_bonuses.map(bonusLabel),
    traits: await loadTraits(sub.racial_traits),
  }
}

export async function getBackgroundOptions(index: string): Promise<BackgroundOptions> {
  const bg = await dnd.getBackground(index)
  return {
    index: bg.index,
    name: bg.name,
    proficiencies: bg.starting_proficiencies.map((p) => p.name.replace(/^Skill: /, '')),
    languageChoice: bg.language_options ? describeChoice(bg.language_options) : null,
    startingEquipment: bg.starting_equipment.map((e) => (e.quantity > 1 ? `${e.quantity}× ${e.equipment.name}` : e.equipment.name)),
    startingEquipmentChoices: (bg.starting_equipment_options ?? []).map(describeChoice),
    startingGold: bg.starting_gold ? `${bg.starting_gold.quantity} ${bg.starting_gold.unit}` : null,
    feature: { name: bg.feature.name, desc: bg.feature.desc.join('\n\n') },
    personality: {
      traits: describeChoice(bg.personality_traits),
      ideals: describeChoice(bg.ideals),
      bonds: describeChoice(bg.bonds),
      flaws: describeChoice(bg.flaws),
    },
  }
}
