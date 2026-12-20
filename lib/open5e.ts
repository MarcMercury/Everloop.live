// ═══════════════════════════════════════════════════════════
// Open5E API Client - D&D 5e SRD + open-licensed 5e content
// Base URL: https://api.open5e.com/v2  (free, no auth)
//
// IMPORTANT: Open5E v2 silently IGNORES unknown query params
// (e.g. `search`, `type__key`, `rarity__key`) and returns the full
// unfiltered list. Only use the filters verified below:
//   name__icontains (NOT on conditions/classes/weapons/armor — those are
//     small, so we fetch all and filter locally), document__key, document__key__in,
//   creatures: type, size, challenge_rating__gte/__lte
//   spells:    level, level__lte, school__key, classes__key, concentration
//   items:     category    magicitems: rarity, requires_attunement
//   classes:   subclass_of   (NOT subclass_of__isnull)
// Not filterable server-side: free-text `search`, environments, rule desc.
// `fields=a,b,c` projects responses; `ordering=` sorts; page size caps at 1000.
// ═══════════════════════════════════════════════════════════

const API_V2 = 'https://api.open5e.com/v2'

// ─── Shared ─────────────────────────────────────────────

export interface Open5EPaginatedResponse<T> {
  count: number
  next: string | null
  previous: string | null
  results: T[]
}

export interface Open5ERef {
  name: string
  key: string
}

export interface Open5EDocumentRef extends Open5ERef {
  display_name?: string
  gamesystem?: Open5ERef
}

/**
 * Source scope for queries.
 * - undefined / 'all' → every Open5E document (SRD + third-party OGL content)
 * - 'srd'            → official SRD 5.1 (2014) + SRD 5.2 (2024)
 * - otherwise        → comma-separated document keys, e.g. 'srd-2014,tob'
 */
export type Open5EScope = 'all' | 'srd' | 'srd-2014' | 'srd-2024' | (string & {})

export const SRD_2014 = 'srd-2014'
export const SRD_2024 = 'srd-2024'

type QueryValue = string | number | boolean | undefined | null

function scopeParams(scope?: Open5EScope): Record<string, string> {
  if (!scope || scope === 'all') return {}
  const keys = scope === 'srd' ? [SRD_2014, SRD_2024] : scope.split(',').map((s) => s.trim()).filter(Boolean)
  if (keys.length === 1) return { document__key: keys[0] }
  return { document__key__in: keys.join(',') }
}

function buildQuery(params: Record<string, QueryValue>): string {
  const query = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null || v === '') continue
    query.set(k, String(v))
  }
  return query.toString()
}

async function open5eFetch<T>(path: string, params: Record<string, QueryValue> = {}): Promise<T> {
  const qs = buildQuery(params)
  const res = await fetch(`${API_V2}${path}${qs ? `?${qs}` : ''}`, {
    headers: { Accept: 'application/json' },
    next: { revalidate: 86400 }, // Cache for 24h - SRD data is static
  })
  if (!res.ok) {
    throw new Error(`Open5E API error (${res.status}): ${(await res.text()).slice(0, 200)}`)
  }
  return res.json()
}

/** Local name filter for resources whose API ignores `name__icontains`. */
function filterByName<T extends { name: string }>(
  data: Open5EPaginatedResponse<T>,
  search: string | undefined,
  limit: number,
): Open5EPaginatedResponse<T> {
  const needle = search?.trim().toLowerCase()
  const results = (needle ? data.results.filter((r) => r.name.toLowerCase().includes(needle)) : data.results).slice(0, limit)
  return { count: results.length, next: null, previous: null, results }
}

/** Parse "1/4", "0.25", "5" → number. Returns undefined for junk. */
export function parseChallengeRating(cr: string | number | undefined | null): number | undefined {
  if (cr === undefined || cr === null || cr === '') return undefined
  if (typeof cr === 'number') return Number.isFinite(cr) ? cr : undefined
  const trimmed = cr.trim()
  if (trimmed.includes('/')) {
    const [n, d] = trimmed.split('/').map(Number)
    return n > 0 && d > 0 ? n / d : undefined
  }
  const n = Number(trimmed)
  return Number.isFinite(n) ? n : undefined
}

// ─── Spells ─────────────────────────────────────────────

export interface Open5ESpell {
  key: string
  name: string
  level: number
  school: Open5ERef
  classes: Open5ERef[]
  desc: string
  higher_level?: string | null
  casting_time: string
  range_text: string
  range?: number | null
  duration: string
  ritual: boolean
  concentration: boolean
  verbal: boolean
  somatic: boolean
  material: boolean
  material_specified?: string | null
  saving_throw_ability?: string | null
  attack_roll?: boolean
  damage_roll?: string | null
  damage_types?: string[]
  target_type?: string | null
  shape_type?: string | null
  shape_size?: number | null
  document: Open5EDocumentRef
}

/** "V, S, M (a tiny ball of bat guano)" */
export function spellComponents(spell: Pick<Open5ESpell, 'verbal' | 'somatic' | 'material' | 'material_specified'>): string {
  const parts: string[] = []
  if (spell.verbal) parts.push('V')
  if (spell.somatic) parts.push('S')
  if (spell.material) parts.push(spell.material_specified ? `M (${spell.material_specified})` : 'M')
  return parts.join(', ')
}

export async function searchSpells(params: {
  search?: string
  level?: number
  maxLevel?: number
  school?: string
  /** Open5E class key, e.g. `srd_wizard` */
  class_key?: string
  concentration?: boolean
  scope?: Open5EScope
  ordering?: string
  limit?: number
}): Promise<Open5EPaginatedResponse<Open5ESpell>> {
  return open5eFetch('/spells/', {
    name__icontains: params.search,
    level: params.level,
    level__lte: params.maxLevel,
    school__key: params.school,
    classes__key: normalizeClassKey(params.class_key),
    concentration: params.concentration,
    ordering: params.ordering ?? 'name',
    limit: params.limit ?? 20,
    ...scopeParams(params.scope),
  })
}

/** Accept bare class names ("Wizard") as well as Open5E keys ("srd_wizard"). */
function normalizeClassKey(key?: string): string | undefined {
  if (!key) return undefined
  const k = key.trim().toLowerCase()
  return k.includes('_') ? k : `srd_${k}`
}

export async function getSpell(key: string): Promise<Open5ESpell> {
  return open5eFetch(`/spells/${encodeURIComponent(key)}/`)
}

// ─── Creatures / Monsters ───────────────────────────────

export type AbilityKey = 'strength' | 'dexterity' | 'constitution' | 'intelligence' | 'wisdom' | 'charisma'
export type AbilityBlock = Record<AbilityKey, number>

export interface Open5EAttack {
  name: string
  attack_type: string
  to_hit_mod: number | null
  reach: number | null
  range: number | null
  long_range: number | null
  damage_die_count: number | null
  damage_die_type: string | null
  damage_bonus: number | null
  damage_type: Open5ERef | null
}

export interface Open5ECreatureAction {
  name: string
  desc: string
  /** ACTION | BONUS_ACTION | REACTION | LEGENDARY_ACTION | LAIR_ACTION */
  action_type: string
  legendary_action_cost?: number | null
  usage_limits?: { type: string; param?: number } | null
  attacks?: Open5EAttack[]
}

export interface Open5ECreatureTrait {
  name: string
  desc: string
}

export interface Open5ECreature {
  key: string
  name: string
  type: Open5ERef
  size: Open5ERef
  challenge_rating: number
  proficiency_bonus?: number | null
  alignment: string
  armor_class: number
  armor_detail?: string
  hit_points: number
  hit_dice?: string | null
  experience_points: number
  speed: Record<string, number | string>
  ability_scores: AbilityBlock
  modifiers: AbilityBlock
  initiative_bonus?: number
  saving_throws: Partial<AbilityBlock>
  skill_bonuses: Record<string, number>
  passive_perception?: number
  languages?: { as_string: string }
  resistances_and_immunities?: {
    damage_immunities_display: string
    damage_resistances_display: string
    damage_vulnerabilities_display: string
    condition_immunities_display: string
  }
  darkvision_range?: number | null
  blindsight_range?: number | null
  tremorsense_range?: number | null
  truesight_range?: number | null
  actions: Open5ECreatureAction[]
  traits: Open5ECreatureTrait[]
  environments: Open5ERef[]
  document: Open5EDocumentRef
}

export interface CreatureSearchParams {
  search?: string
  /** Exact CR — "1/4", "0.25", "5" */
  cr?: string
  crMin?: number
  crMax?: number
  /** Creature type key, e.g. `undead` */
  type?: string
  /** Size key, e.g. `large` */
  size?: string
  scope?: Open5EScope
  ordering?: string
  limit?: number
}

function creatureFilters(params: CreatureSearchParams): Record<string, QueryValue> {
  const exact = parseChallengeRating(params.cr)
  // Legacy callers pass v1's `challenge_rating_decimal`; v2 calls it `challenge_rating`.
  const ordering = params.ordering?.replace('challenge_rating_decimal', 'challenge_rating')
  return {
    name__icontains: params.search,
    challenge_rating__gte: exact ?? params.crMin,
    challenge_rating__lte: exact ?? params.crMax,
    type: params.type,
    size: params.size,
    ordering,
    ...scopeParams(params.scope),
  }
}

export async function searchCreatures(
  params: CreatureSearchParams,
): Promise<Open5EPaginatedResponse<Open5ECreature>> {
  return open5eFetch('/creatures/', { ...creatureFilters(params), limit: params.limit ?? 20 })
}

export async function getCreature(key: string): Promise<Open5ECreature> {
  return open5eFetch(`/creatures/${encodeURIComponent(key)}/`)
}

export type Open5ECreatureSummary = Pick<
  Open5ECreature,
  'key' | 'name' | 'type' | 'size' | 'challenge_rating' | 'experience_points' | 'hit_points' | 'armor_class' | 'environments' | 'modifiers'
>

const CREATURE_SUMMARY_FIELDS = 'key,name,type,size,challenge_rating,experience_points,hit_points,armor_class,environments,modifiers'

/**
 * Lightweight bestiary listing for encounter generation. Environments can't
 * be filtered server-side, so callers filter `environments` locally.
 * Defaults to the 2014 SRD (~325 creatures) to keep payloads small.
 */
export async function listCreatureSummaries(
  params: Omit<CreatureSearchParams, 'limit'> = {},
): Promise<Open5ECreatureSummary[]> {
  const data = await open5eFetch<Open5EPaginatedResponse<Open5ECreatureSummary>>('/creatures/', {
    ...creatureFilters({ scope: SRD_2014, ...params }),
    fields: CREATURE_SUMMARY_FIELDS,
    limit: 1000,
  })
  return data.results
}

// ─── Classes ────────────────────────────────────────────

export interface Open5EClassFeature {
  key: string
  name: string
  desc: string
  [extra: string]: unknown
}

export interface Open5EClass {
  key: string
  name: string
  desc: string
  hit_dice: string
  hit_points?: {
    hit_dice: string
    hit_dice_name: string
    hit_points_at_1st_level: string
    hit_points_at_higher_levels: string
  }
  saving_throws: { name: string }[]
  features: Open5EClassFeature[]
  subclass_of: Open5ERef | null
  caster_type?: string | null
  primary_abilities?: string[]
  document: Open5EDocumentRef
}

export async function getClasses(params: { scope?: Open5EScope; baseOnly?: boolean } = {}): Promise<Open5EPaginatedResponse<Open5EClass>> {
  const data = await open5eFetch<Open5EPaginatedResponse<Open5EClass>>('/classes/', {
    limit: 500,
    ...scopeParams(params.scope),
  })
  if (!params.baseOnly) return data
  // `subclass_of__isnull` is ignored server-side; filter locally.
  const results = data.results.filter((c) => !c.subclass_of)
  return { ...data, count: results.length, results }
}

export async function getClass(key: string): Promise<Open5EClass> {
  return open5eFetch(`/classes/${encodeURIComponent(key)}/`)
}

// ─── Items, Magic Items, Weapons, Armor ─────────────────

export interface Open5EItem {
  key: string
  name: string
  desc: string
  category: Open5ERef
  cost?: string
  weight?: string
  weight_unit?: string
  document: Open5EDocumentRef
}

export async function searchItems(params: {
  search?: string
  /** e.g. `adventuring-gear`, `weapon`, `armor`, `tools` */
  category?: string
  scope?: Open5EScope
  limit?: number
}): Promise<Open5EPaginatedResponse<Open5EItem>> {
  return open5eFetch('/items/', {
    name__icontains: params.search,
    category: params.category,
    limit: params.limit ?? 20,
    ...scopeParams(params.scope),
  })
}

export type MagicItemRarity = 'common' | 'uncommon' | 'rare' | 'very-rare' | 'legendary' | 'artifact'

export interface Open5EMagicItem extends Open5EItem {
  rarity: Open5ERef & { rank: number }
  requires_attunement: boolean
  attunement_detail?: string | null
}

export async function searchMagicItems(params: {
  search?: string
  rarity?: MagicItemRarity | (string & {})
  requiresAttunement?: boolean
  scope?: Open5EScope
  limit?: number
}): Promise<Open5EPaginatedResponse<Open5EMagicItem>> {
  return open5eFetch('/magicitems/', {
    name__icontains: params.search,
    rarity: params.rarity,
    requires_attunement: params.requiresAttunement,
    limit: params.limit ?? 20,
    ...scopeParams(params.scope),
  })
}

export type Open5EMagicItemSummary = Pick<Open5EMagicItem, 'key' | 'name' | 'rarity' | 'category' | 'requires_attunement'>

/** All magic items of one rarity (projected) — for treasure rolls. */
export async function listMagicItemSummaries(params: {
  rarity: MagicItemRarity
  scope?: Open5EScope
}): Promise<Open5EMagicItemSummary[]> {
  const data = await open5eFetch<Open5EPaginatedResponse<Open5EMagicItemSummary>>('/magicitems/', {
    rarity: params.rarity,
    fields: 'key,name,rarity,category,requires_attunement',
    limit: 1000,
    ...scopeParams(params.scope ?? SRD_2014),
  })
  return data.results
}

export interface Open5EWeapon {
  key: string
  name: string
  damage_dice: string
  damage_type: Open5ERef
  properties: { property: { name: string; type: string | null; desc: string }; detail?: string | null }[]
  range: number
  long_range: number
  distance_unit: string
  is_simple: boolean
  is_improvised: boolean
  document: Open5EDocumentRef
}

export async function searchWeapons(params: {
  search?: string
  scope?: Open5EScope
  limit?: number
}): Promise<Open5EPaginatedResponse<Open5EWeapon>> {
  const data = await open5eFetch<Open5EPaginatedResponse<Open5EWeapon>>('/weapons/', {
    limit: 500,
    ...scopeParams(params.scope),
  })
  return filterByName(data, params.search, params.limit ?? 50)
}

export interface Open5EArmor {
  key: string
  name: string
  /** light | medium | heavy | shield */
  category: string
  ac_base: number
  ac_add_dexmod: boolean
  ac_cap_dexmod: number | null
  ac_display: string
  grants_stealth_disadvantage: boolean
  strength_score_required: number | null
  document: Open5EDocumentRef
}

export async function searchArmor(params: {
  search?: string
  scope?: Open5EScope
  limit?: number
}): Promise<Open5EPaginatedResponse<Open5EArmor>> {
  const data = await open5eFetch<Open5EPaginatedResponse<Open5EArmor>>('/armor/', {
    limit: 500,
    ...scopeParams(params.scope),
  })
  return filterByName(data, params.search, params.limit ?? 50)
}

// ─── Conditions ─────────────────────────────────────────

export interface Open5ECondition {
  key: string
  name: string
  descriptions: { desc: string; document: string; gamesystem: string }[]
}

export async function getConditions(): Promise<Open5EPaginatedResponse<Open5ECondition>> {
  return open5eFetch('/conditions/', { limit: 100 })
}

// ─── Character Options: Backgrounds, Feats, Species ─────

export interface Open5EBenefit {
  name?: string
  desc: string
  type?: string | null
}

export interface Open5EBackground {
  key: string
  name: string
  desc: string
  benefits: Open5EBenefit[]
  document: Open5EDocumentRef
}

export async function searchBackgrounds(params: {
  search?: string
  scope?: Open5EScope
  limit?: number
}): Promise<Open5EPaginatedResponse<Open5EBackground>> {
  return open5eFetch('/backgrounds/', {
    name__icontains: params.search,
    limit: params.limit ?? 50,
    ...scopeParams(params.scope),
  })
}

export interface Open5EFeat {
  key: string
  name: string
  desc: string
  type?: string
  prerequisite?: string
  has_prerequisite?: boolean
  benefits: Open5EBenefit[]
  document: Open5EDocumentRef
}

export async function searchFeats(params: {
  search?: string
  scope?: Open5EScope
  limit?: number
}): Promise<Open5EPaginatedResponse<Open5EFeat>> {
  return open5eFetch('/feats/', {
    name__icontains: params.search,
    limit: params.limit ?? 50,
    ...scopeParams(params.scope),
  })
}

export interface Open5ESpecies {
  key: string
  name: string
  desc: string
  is_subspecies: boolean
  subspecies_of: Open5ERef | null
  traits: { name: string; desc: string; type: string | null; order: number | null }[]
  document: Open5EDocumentRef
}

export async function searchSpecies(params: {
  search?: string
  scope?: Open5EScope
  limit?: number
}): Promise<Open5EPaginatedResponse<Open5ESpecies>> {
  return open5eFetch('/species/', {
    name__icontains: params.search,
    limit: params.limit ?? 50,
    ...scopeParams(params.scope),
  })
}

// ─── Rules & Rulesets (SRD 5.1 + 5.2 rules text) ────────

export interface Open5ERule {
  key: string
  name: string
  desc: string
  /** Parent ruleset key, e.g. `srd_combat-sequence` */
  ruleset: string
  index: number
}

export interface Open5ERuleset {
  key: string
  name: string
  desc: string
}

/** Name-only rule search (server-side). For full-text use `lib/srd/rules-search`. */
export async function searchRules(params: {
  search?: string
  scope?: Open5EScope
  limit?: number
}): Promise<Open5EPaginatedResponse<Open5ERule>> {
  return open5eFetch('/rules/', {
    name__icontains: params.search,
    fields: 'key,name,desc,ruleset,index',
    limit: params.limit ?? 20,
    ...scopeParams(params.scope),
  })
}

/** Entire SRD rules corpus (~300 entries, ~350KB). Cached 24h. */
export async function listAllRules(scope: Open5EScope = 'srd'): Promise<Open5ERule[]> {
  const data = await open5eFetch<Open5EPaginatedResponse<Open5ERule>>('/rules/', {
    fields: 'key,name,desc,ruleset,index',
    limit: 1000,
    ...scopeParams(scope),
  })
  return data.results
}

export async function listRulesets(scope: Open5EScope = 'srd'): Promise<Open5ERuleset[]> {
  const data = await open5eFetch<Open5EPaginatedResponse<Open5ERuleset>>('/rulesets/', {
    fields: 'key,name,desc',
    limit: 200,
    ...scopeParams(scope),
  })
  return data.results
}

// ─── Environments (for encounter terrain) ───────────────

export interface Open5EEnvironment {
  key: string
  name: string
  desc: string
  aquatic: boolean
  planar: boolean
  interior: boolean
}

export async function listEnvironments(): Promise<Open5EEnvironment[]> {
  const data = await open5eFetch<Open5EPaginatedResponse<Open5EEnvironment>>('/environments/', {
    fields: 'key,name,desc,aquatic,planar,interior',
    limit: 200,
  })
  return data.results
}

// ─── Global Search (v2 fan-out; the v1 /search endpoint is gone) ──

export interface Open5ESearchResult {
  name: string
  key: string
  /** Open5E v2 resource, e.g. `spells`, `creatures` */
  route: string
  document_key: string
}

const GLOBAL_SEARCH_ROUTES = [
  'spells', 'creatures', 'magicitems', 'items', 'conditions',
  'feats', 'species', 'backgrounds', 'classes', 'rules',
] as const
// These ignore name__icontains server-side and are small enough to filter locally.
const LOCALLY_FILTERED_ROUTES = new Set<string>(['conditions', 'classes'])

export async function globalSearch(
  text: string,
  limit = 20,
  scope?: Open5EScope,
): Promise<Open5EPaginatedResponse<Open5ESearchResult>> {
  const perRoute = Math.max(3, Math.ceil(limit / 2))
  const settled = await Promise.allSettled(
    GLOBAL_SEARCH_ROUTES.map(async (route) => {
      const local = LOCALLY_FILTERED_ROUTES.has(route)
      const raw = await open5eFetch<Open5EPaginatedResponse<{ key: string; name: string; document?: { key: string } | string }>>(
        `/${route}/`,
        {
          name__icontains: local ? undefined : text,
          fields: 'key,name,document',
          limit: local ? 500 : perRoute,
          ...scopeParams(scope),
        },
      )
      const data = local ? filterByName(raw, text, perRoute) : raw
      return data.results.map<Open5ESearchResult>((r) => ({
        name: r.name,
        key: r.key,
        route,
        document_key: typeof r.document === 'string' ? r.document : r.document?.key ?? '',
      }))
    }),
  )
  const needle = text.toLowerCase()
  const results = settled
    .flatMap((s) => (s.status === 'fulfilled' ? s.value : []))
    // Exact and prefix matches first.
    .sort((a, b) => rankName(a.name, needle) - rankName(b.name, needle) || a.name.localeCompare(b.name))
    .slice(0, limit)
  return { count: results.length, next: null, previous: null, results }
}

function rankName(name: string, needle: string): number {
  const n = name.toLowerCase()
  if (n === needle) return 0
  if (n.startsWith(needle)) return 1
  return 2
}
