// ═══════════════════════════════════════════════════════════
// D&D 5e SRD API Client (dnd5eapi.co)
// Base URL: https://www.dnd5eapi.co/api/2014
// Free, no auth required - official 5e SRD data
// Complements Open5E with features, proficiencies, subclasses
// ═══════════════════════════════════════════════════════════

const API_ROOT = 'https://www.dnd5eapi.co/api'
const API_BASE = `${API_ROOT}/2014`

export interface ApiReference {
  index: string
  name: string
  url: string
}

/** dnd5eapi "Choice" — e.g. choose 2 skills from a list. Options vary by option_type. */
export interface DndChoice {
  desc?: string
  choose: number
  type: string
  from: {
    option_set_type: 'options_array' | 'equipment_category' | 'resource_list' | string
    options?: Record<string, unknown>[]
    equipment_category?: ApiReference
    resource_list_url?: string
  }
}

export interface DndAbilityBonus {
  ability_score: ApiReference
  bonus: number
}

export interface DndScorePrerequisite {
  ability_score: ApiReference
  minimum_score: number
}

export interface DndApiListResponse {
  count: number
  results: ApiReference[]
}

export class Dnd5eNotFoundError extends Error {}

async function dnd5eFetch<T>(endpoint: string, base = API_BASE): Promise<T> {
  const res = await fetch(`${base}${endpoint}`, {
    headers: { Accept: 'application/json' },
    next: { revalidate: 86400 }, // Cache for 24h
  })
  if (!res.ok) {
    const body = (await res.text()).slice(0, 200)
    if (res.status === 404) throw new Dnd5eNotFoundError(`D&D 5e API: not found (${endpoint})`)
    throw new Error(`D&D 5e API error (${res.status}): ${body}`)
  }
  return res.json()
}

// ─── Classes & Subclasses ───────────────────────────────

export interface DndClass {
  index: string
  name: string
  hit_die: number
  proficiency_choices: DndChoice[]
  proficiencies: ApiReference[]
  saving_throws: ApiReference[]
  starting_equipment: { equipment: ApiReference; quantity: number }[]
  starting_equipment_options: DndChoice[]
  class_levels: string // URL
  multi_classing?: {
    prerequisites?: DndScorePrerequisite[]
    prerequisite_options?: DndChoice
    proficiencies?: ApiReference[]
    proficiency_choices?: DndChoice[]
  }
  spellcasting?: {
    level: number
    spellcasting_ability: ApiReference
    info: { name: string; desc: string[] }[]
  }
  subclasses: ApiReference[]
}

export async function getClass(index: string): Promise<DndClass> {
  return dnd5eFetch(`/classes/${index}`)
}

export async function listClasses(): Promise<DndApiListResponse> {
  return dnd5eFetch('/classes')
}

export interface DndClassLevel {
  level: number
  ability_score_bonuses: number
  prof_bonus: number
  features: ApiReference[]
  spellcasting?: Record<string, number>
  class_specific?: Record<string, unknown>
  /** Present on subclass-specific level entries mixed into /levels. */
  subclass?: ApiReference
}

export async function getClassLevels(classIndex: string): Promise<DndClassLevel[]> {
  return dnd5eFetch(`/classes/${classIndex}/levels`)
}

export async function getClassMultiClassing(classIndex: string): Promise<NonNullable<DndClass['multi_classing']>> {
  return dnd5eFetch(`/classes/${classIndex}/multi-classing`)
}

export async function getClassStartingEquipment(classIndex: string): Promise<{
  starting_equipment: DndClass['starting_equipment']
  starting_equipment_options: DndChoice[]
}> {
  return dnd5eFetch(`/classes/${classIndex}/starting-equipment`)
}

export async function getClassLevel(
  classIndex: string,
  level: number
): Promise<DndClassLevel> {
  return dnd5eFetch(`/classes/${classIndex}/levels/${level}`)
}

export async function getSubclass(index: string): Promise<{
  index: string
  name: string
  class: ApiReference
  desc: string[]
  subclass_flavor: string
  subclass_levels: string
}> {
  return dnd5eFetch(`/subclasses/${index}`)
}

// ─── Features (class features, racial traits) ──────────

export interface DndFeature {
  index: string
  name: string
  class: ApiReference
  level: number
  desc: string[]
  prerequisites: { type: string; level?: number }[]
}

export async function getFeature(index: string): Promise<DndFeature> {
  return dnd5eFetch(`/features/${index}`)
}

export async function getClassFeatures(classIndex: string): Promise<DndApiListResponse> {
  return dnd5eFetch(`/classes/${classIndex}/features`)
}

// ─── Spells (with class filtering) ─────────────────────

export interface DndSpell {
  index: string
  name: string
  level: number
  school: ApiReference
  casting_time: string
  range: string
  components: string[]
  material?: string
  duration: string
  concentration: boolean
  ritual: boolean
  desc: string[]
  higher_level?: string[]
  damage?: {
    damage_type?: ApiReference
    damage_at_slot_level?: Record<string, string>
    damage_at_character_level?: Record<string, string>
  }
  heal_at_slot_level?: Record<string, string>
  classes: ApiReference[]
  subclasses: ApiReference[]
}

export async function getSpell(index: string): Promise<DndSpell> {
  return dnd5eFetch(`/spells/${index}`)
}

export async function getClassSpells(classIndex: string): Promise<DndApiListResponse> {
  return dnd5eFetch(`/classes/${classIndex}/spells`)
}

export async function listSpells(params: {
  name?: string
  level?: number[]
  school?: string[]
} = {}): Promise<DndApiListResponse> {
  const query = new URLSearchParams()
  if (params.name) query.set('name', params.name)
  if (params.level?.length) query.set('level', params.level.join(','))
  if (params.school?.length) query.set('school', params.school.join(','))
  const qs = query.toString()
  return dnd5eFetch(`/spells${qs ? `?${qs}` : ''}`)
}

// ─── Monsters ───────────────────────────────────────────

export interface DndMonster {
  index: string
  name: string
  type: string
  subtype?: string
  alignment: string
  armor_class: { type: string; value: number }[]
  hit_points: number
  hit_dice: string
  hit_points_roll: string
  speed: Record<string, string>
  strength: number
  dexterity: number
  constitution: number
  intelligence: number
  wisdom: number
  charisma: number
  proficiencies: { value: number; proficiency: ApiReference }[]
  damage_vulnerabilities: string[]
  damage_resistances: string[]
  damage_immunities: string[]
  condition_immunities: ApiReference[]
  senses: Record<string, string>
  languages: string
  challenge_rating: number
  xp: number
  special_abilities?: { name: string; desc: string; usage?: { type: string; times?: number } }[]
  actions?: {
    name: string
    desc: string
    attack_bonus?: number
    damage?: { damage_type: ApiReference; damage_dice: string }[]
    usage?: { type: string; times?: number; dice?: string; min_value?: number }
  }[]
  legendary_actions?: { name: string; desc: string }[]
}

export async function getMonster(index: string): Promise<DndMonster> {
  return dnd5eFetch(`/monsters/${index}`)
}

export async function listMonsters(params?: {
  name?: string
  challenge_rating?: number[]
}): Promise<DndApiListResponse> {
  const query = new URLSearchParams()
  if (params?.name) query.set('name', params.name)
  if (params?.challenge_rating?.length) {
    query.set('challenge_rating', params.challenge_rating.join(','))
  }
  const qs = query.toString()
  return dnd5eFetch(`/monsters${qs ? `?${qs}` : ''}`)
}

// ─── Equipment ──────────────────────────────────────────

export interface DndEquipment {
  index: string
  name: string
  equipment_category: ApiReference
  cost: { quantity: number; unit: string }
  weight?: number
  desc?: string[]
  weapon_category?: string
  weapon_range?: string
  damage?: { damage_dice: string; damage_type: ApiReference }
  range?: { normal: number; long?: number }
  properties?: ApiReference[]
  armor_category?: string
  armor_class?: { base: number; dex_bonus: boolean; max_bonus?: number }
  str_minimum?: number
  stealth_disadvantage?: boolean
}

export async function getEquipment(index: string): Promise<DndEquipment> {
  return dnd5eFetch(`/equipment/${index}`)
}

export async function listEquipmentByCategory(
  category: string
): Promise<DndApiListResponse> {
  return dnd5eFetch(`/equipment-categories/${category}`)
}

// ─── Magic Items ────────────────────────────────────────

export interface DndMagicItem {
  index: string
  name: string
  equipment_category: ApiReference
  rarity: { name: string }
  desc: string[]
  variants: ApiReference[]
}

export async function getMagicItem(index: string): Promise<DndMagicItem> {
  return dnd5eFetch(`/magic-items/${index}`)
}

// ─── Conditions ─────────────────────────────────────────

export interface DndCondition {
  index: string
  name: string
  desc: string[]
}

export async function getCondition(index: string): Promise<DndCondition> {
  return dnd5eFetch(`/conditions/${index}`)
}

export async function listConditions(): Promise<DndApiListResponse> {
  return dnd5eFetch('/conditions')
}

// ─── Skills ─────────────────────────────────────────────

export interface DndSkill {
  index: string
  name: string
  desc: string[]
  ability_score: ApiReference
}

export async function getSkill(index: string): Promise<DndSkill> {
  return dnd5eFetch(`/skills/${index}`)
}

// ─── Proficiencies ──────────────────────────────────────

export async function getClassProficiencies(
  classIndex: string
): Promise<DndApiListResponse> {
  return dnd5eFetch(`/classes/${classIndex}/proficiencies`)
}

// ─── Races & Subraces ───────────────────────────────────

export interface DndRace {
  index: string
  name: string
  speed: number
  ability_bonuses: DndAbilityBonus[]
  ability_bonus_options?: DndChoice
  alignment: string
  age: string
  size: string
  size_description: string
  languages: ApiReference[]
  language_options?: DndChoice
  language_desc: string
  starting_proficiencies?: ApiReference[]
  starting_proficiency_options?: DndChoice
  traits: ApiReference[]
  subraces: ApiReference[]
}

export async function listRaces(): Promise<DndApiListResponse> {
  return dnd5eFetch('/races')
}

export async function getRace(index: string): Promise<DndRace> {
  return dnd5eFetch(`/races/${index}`)
}

export interface DndSubrace {
  index: string
  name: string
  race: ApiReference
  desc: string
  ability_bonuses: DndAbilityBonus[]
  starting_proficiencies?: ApiReference[]
  languages?: ApiReference[]
  language_options?: DndChoice
  racial_traits: ApiReference[]
}

export async function getSubrace(index: string): Promise<DndSubrace> {
  return dnd5eFetch(`/subraces/${index}`)
}

// ─── Backgrounds ────────────────────────────────────────

export interface DndBackground {
  index: string
  name: string
  starting_proficiencies: ApiReference[]
  language_options?: DndChoice
  starting_equipment: { equipment: ApiReference; quantity: number }[]
  starting_equipment_options: DndChoice[]
  starting_gold?: { quantity: number; unit: string }
  feature: { name: string; desc: string[] }
  personality_traits: DndChoice
  ideals: DndChoice
  bonds: DndChoice
  flaws: DndChoice
}

export async function listBackgrounds(): Promise<DndApiListResponse> {
  return dnd5eFetch('/backgrounds')
}

export async function getBackground(index: string): Promise<DndBackground> {
  return dnd5eFetch(`/backgrounds/${index}`)
}

// ─── Feats ──────────────────────────────────────────────

export interface DndFeat {
  index: string
  name: string
  prerequisites: DndScorePrerequisite[]
  desc: string[]
}

export async function listFeats(): Promise<DndApiListResponse> {
  return dnd5eFetch('/feats')
}

export async function getFeat(index: string): Promise<DndFeat> {
  return dnd5eFetch(`/feats/${index}`)
}

// ─── Ability Scores, Languages, Alignments ──────────────

export interface DndAbilityScore {
  index: string
  name: string
  full_name: string
  desc: string[]
  skills: ApiReference[]
}

export async function getAbilityScore(index: string): Promise<DndAbilityScore> {
  return dnd5eFetch(`/ability-scores/${index}`)
}

export async function listAbilityScores(): Promise<DndApiListResponse> {
  return dnd5eFetch('/ability-scores')
}

export async function listLanguages(): Promise<DndApiListResponse> {
  return dnd5eFetch('/languages')
}

export async function getLanguage(index: string): Promise<{
  index: string
  name: string
  type: string
  typical_speakers: string[]
  script?: string
  desc?: string
}> {
  return dnd5eFetch(`/languages/${index}`)
}

export async function listAlignments(): Promise<DndApiListResponse> {
  return dnd5eFetch('/alignments')
}

export async function getAlignment(index: string): Promise<{
  index: string
  name: string
  abbreviation: string
  desc: string
}> {
  return dnd5eFetch(`/alignments/${index}`)
}

// ─── Rules ──────────────────────────────────────────────

export async function listRules(): Promise<DndApiListResponse> {
  return dnd5eFetch('/rules')
}

/**
 * dnd5eapi merged the old /rule-sections into /rules (137 entries, each with
 * markdown `desc`). Parent rules additionally list `subsections`.
 */
export async function getRule(index: string): Promise<{
  index: string
  name: string
  desc: string
  subsections?: ApiReference[]
}> {
  return dnd5eFetch(`/rules/${index}`)
}

// ─── Traits (Racial Traits) ────────────────────────────

export async function getTrait(index: string): Promise<{
  index: string
  name: string
  desc: string[]
  races: ApiReference[]
  subraces: ApiReference[]
  proficiencies: ApiReference[]
}> {
  return dnd5eFetch(`/traits/${index}`)
}

// ─── 2024 SRD (5.2, CC-BY-4.0) ──────────────────────────
// Shapes differ from 2014 (species/subspecies replace races/subraces,
// weapon mastery, poisons), so these are exposed as untyped passthroughs
// until the app adopts 2024 rules.

export const DND_2024_RESOURCES = [
  'ability-scores', 'alignments', 'backgrounds', 'classes', 'conditions', 'damage-types',
  'equipment', 'equipment-categories', 'feats', 'features', 'languages', 'magic-items',
  'magic-schools', 'monsters', 'poisons', 'proficiencies', 'skills', 'species', 'spells',
  'subclasses', 'subspecies', 'traits', 'weapon-mastery-properties', 'weapon-properties',
] as const

export type Dnd2024Resource = (typeof DND_2024_RESOURCES)[number]

export function isDnd2024Resource(value: string): value is Dnd2024Resource {
  return (DND_2024_RESOURCES as readonly string[]).includes(value)
}

/** List (no index) or fetch one entry from the 2024 SRD. */
export async function get2024<T = unknown>(resource: Dnd2024Resource, index?: string): Promise<T> {
  return dnd5eFetch(`/${resource}${index ? `/${index}` : ''}`, `${API_ROOT}/2024`)
}
