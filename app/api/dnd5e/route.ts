// ═══════════════════════════════════════════════════════════
// D&D 5e SRD API Route - raw dnd5eapi.co (2014 SRD) proxy
// GET /api/dnd5e?type=class&index=wizard
// GET /api/dnd5e?edition=2024&type=species&index=dwarf   (2024 SRD passthrough;
//     type = any resource in DND_2024_RESOURCES, index optional → list)
// For curated bundles (character options, rules search) prefer /api/srd/*.
// ═══════════════════════════════════════════════════════════

import { NextRequest, NextResponse } from 'next/server'
import * as dnd from '@/lib/dnd5e-api'

type Handler = (args: { index?: string; level?: number; params: URLSearchParams }) => Promise<unknown>

const csv = (v: string | null) => (v ? v.split(',').map((s) => s.trim()).filter(Boolean) : undefined)

// `true` in the tuple = `index` is required.
const HANDLERS: Record<string, [boolean, Handler]> = {
  classes: [false, () => dnd.listClasses()],
  class: [true, ({ index }) => dnd.getClass(index!)],
  'class-levels': [true, ({ index }) => dnd.getClassLevels(index!)],
  'class-level': [true, ({ index, level }) => {
    if (level === undefined) throw new RangeError('level required')
    return dnd.getClassLevel(index!, level)
  }],
  'class-features': [true, ({ index }) => dnd.getClassFeatures(index!)],
  'class-spells': [true, ({ index }) => dnd.getClassSpells(index!)],
  'class-proficiencies': [true, ({ index }) => dnd.getClassProficiencies(index!)],
  'multi-classing': [true, ({ index }) => dnd.getClassMultiClassing(index!)],
  'starting-equipment': [true, ({ index }) => dnd.getClassStartingEquipment(index!)],
  subclass: [true, ({ index }) => dnd.getSubclass(index!)],
  spell: [true, ({ index }) => dnd.getSpell(index!)],
  spells: [false, ({ params }) => dnd.listSpells({
    name: params.get('name') ?? undefined,
    level: csv(params.get('level'))?.map(Number),
    school: csv(params.get('school')),
  })],
  monster: [true, ({ index }) => dnd.getMonster(index!)],
  monsters: [false, ({ params }) => dnd.listMonsters({
    name: params.get('name') ?? undefined,
    challenge_rating: csv(params.get('cr'))?.map(Number),
  })],
  equipment: [true, ({ index }) => dnd.getEquipment(index!)],
  'equipment-category': [true, ({ index }) => dnd.listEquipmentByCategory(index!)],
  'magic-item': [true, ({ index }) => dnd.getMagicItem(index!)],
  condition: [true, ({ index }) => dnd.getCondition(index!)],
  conditions: [false, () => dnd.listConditions()],
  skill: [true, ({ index }) => dnd.getSkill(index!)],
  feature: [true, ({ index }) => dnd.getFeature(index!)],
  trait: [true, ({ index }) => dnd.getTrait(index!)],
  races: [false, () => dnd.listRaces()],
  race: [true, ({ index }) => dnd.getRace(index!)],
  subrace: [true, ({ index }) => dnd.getSubrace(index!)],
  backgrounds: [false, () => dnd.listBackgrounds()],
  background: [true, ({ index }) => dnd.getBackground(index!)],
  feats: [false, () => dnd.listFeats()],
  feat: [true, ({ index }) => dnd.getFeat(index!)],
  'ability-scores': [false, () => dnd.listAbilityScores()],
  'ability-score': [true, ({ index }) => dnd.getAbilityScore(index!)],
  languages: [false, () => dnd.listLanguages()],
  language: [true, ({ index }) => dnd.getLanguage(index!)],
  alignments: [false, () => dnd.listAlignments()],
  alignment: [true, ({ index }) => dnd.getAlignment(index!)],
  rules: [false, () => dnd.listRules()],
  rule: [true, ({ index }) => dnd.getRule(index!)],
  // Legacy aliases: dnd5eapi folded /rule-sections into /rules.
  'rule-sections': [false, () => dnd.listRules()],
  'rule-section': [true, ({ index }) => dnd.getRule(index!)],
}

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl
  const type = searchParams.get('type')
  const index = searchParams.get('index')?.trim().toLowerCase() || undefined
  const levelParam = searchParams.get('level')
  const level = levelParam !== null && levelParam !== '' ? Number(levelParam) : undefined

  if (!type) {
    return NextResponse.json(
      { error: 'Missing required parameter: type', types: Object.keys(HANDLERS) },
      { status: 400 },
    )
  }
  if (index && !/^[a-z0-9-]+$/.test(index)) {
    return NextResponse.json({ error: 'index must be kebab-case' }, { status: 400 })
  }

  const edition = searchParams.get('edition') ?? '2014'
  if (edition === '2024') {
    if (!dnd.isDnd2024Resource(type)) {
      return NextResponse.json({ error: `Unknown 2024 type: ${type}`, types: dnd.DND_2024_RESOURCES }, { status: 400 })
    }
    return respond(() => dnd.get2024(type, index))
  }
  if (edition !== '2014') {
    return NextResponse.json({ error: 'edition must be 2014 or 2024' }, { status: 400 })
  }

  const entry = HANDLERS[type]
  if (!entry) {
    return NextResponse.json({ error: `Unknown type: ${type}`, types: Object.keys(HANDLERS) }, { status: 400 })
  }
  const [needsIndex, handler] = entry
  if (needsIndex && !index) {
    return NextResponse.json({ error: 'index required' }, { status: 400 })
  }
  return respond(() => handler({ index, level, params: searchParams }))
}

async function respond(run: () => Promise<unknown>) {
  try {
    return NextResponse.json(await run())
  } catch (err) {
    if (err instanceof RangeError) return NextResponse.json({ error: err.message }, { status: 400 })
    if (err instanceof dnd.Dnd5eNotFoundError) return NextResponse.json({ error: err.message }, { status: 404 })
    const message = err instanceof Error ? err.message : 'Unknown error'
    return NextResponse.json({ error: message }, { status: 502 })
  }
}
