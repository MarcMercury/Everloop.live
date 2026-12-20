// ═══════════════════════════════════════════════════════════
// Open5E API Route - Lookup D&D 5e SRD Data
// GET /api/open5e?type=spells&search=fireball
// Optional on most types: scope=srd|srd-2014|srd-2024|all|<doc keys>
// For curated helpers (rules search, encounters, treasure, character
// options) prefer /api/srd/*.
// ═══════════════════════════════════════════════════════════

import { NextRequest, NextResponse } from 'next/server'
import {
  searchSpells,
  getSpell,
  searchCreatures,
  getCreature,
  searchItems,
  searchMagicItems,
  searchWeapons,
  searchArmor,
  getConditions,
  searchBackgrounds,
  searchFeats,
  searchSpecies,
  searchRules,
  listRulesets,
  listEnvironments,
  getClasses,
  getClass,
  globalSearch,
} from '@/lib/open5e'

type ResourceType =
  | 'spells' | 'spell'
  | 'creatures' | 'creature'
  | 'items' | 'magic-items'
  | 'weapons' | 'armor'
  | 'conditions' | 'backgrounds'
  | 'feats' | 'species'
  | 'rules' | 'rulesets' | 'environments'
  | 'classes' | 'class'
  | 'search'

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl
  const type = searchParams.get('type') as ResourceType | null
  const search = searchParams.get('search') ?? undefined
  const key = searchParams.get('key') ?? undefined
  const limit = searchParams.get('limit') ? Math.min(100, Number(searchParams.get('limit')) || 20) : undefined
  const scope = searchParams.get('scope') ?? undefined
  const num = (name: string) => {
    const v = searchParams.get(name)
    return v !== null && v !== '' && Number.isFinite(Number(v)) ? Number(v) : undefined
  }

  if (!type) {
    return NextResponse.json(
      { error: 'Missing required parameter: type' },
      { status: 400 }
    )
  }

  try {
    let data: unknown

    switch (type) {
      case 'spells':
        data = await searchSpells({
          search,
          level: num('level'),
          maxLevel: num('max_level'),
          school: searchParams.get('school') ?? undefined,
          class_key: searchParams.get('class') ?? undefined,
          concentration: searchParams.has('concentration') ? searchParams.get('concentration') === 'true' : undefined,
          scope,
          limit,
        })
        break
      case 'spell':
        if (!key) return NextResponse.json({ error: 'key required for spell lookup' }, { status: 400 })
        data = await getSpell(key)
        break
      case 'creatures':
        data = await searchCreatures({
          search,
          cr: searchParams.get('cr') ?? undefined,
          crMin: num('cr_min'),
          crMax: num('cr_max'),
          type: searchParams.get('creature_type') ?? undefined,
          size: searchParams.get('size') ?? undefined,
          ordering: searchParams.get('ordering') ?? undefined,
          scope,
          limit,
        })
        break
      case 'creature':
        if (!key) return NextResponse.json({ error: 'key required for creature lookup' }, { status: 400 })
        data = await getCreature(key)
        break
      case 'items':
        data = await searchItems({
          search,
          category: searchParams.get('category') ?? undefined,
          scope,
          limit,
        })
        break
      case 'magic-items':
        data = await searchMagicItems({
          search,
          rarity: searchParams.get('rarity') ?? undefined,
          scope,
          limit,
        })
        break
      case 'weapons':
        data = await searchWeapons({ search, scope, limit })
        break
      case 'armor':
        data = await searchArmor({ search, scope, limit })
        break
      case 'conditions':
        data = await getConditions()
        break
      case 'backgrounds':
        data = await searchBackgrounds({ search, scope, limit })
        break
      case 'feats':
        data = await searchFeats({ search, scope, limit })
        break
      case 'species':
        data = await searchSpecies({ search, scope, limit })
        break
      case 'rules':
        data = await searchRules({ search, scope, limit })
        break
      case 'rulesets':
        data = await listRulesets(scope)
        break
      case 'environments':
        data = await listEnvironments()
        break
      case 'classes':
        data = await getClasses({ scope, baseOnly: searchParams.get('base_only') === 'true' })
        break
      case 'class':
        if (!key) return NextResponse.json({ error: 'key required for class lookup' }, { status: 400 })
        data = await getClass(key)
        break
      case 'search':
        if (!search) return NextResponse.json({ error: 'search query required' }, { status: 400 })
        data = await globalSearch(search, limit, scope)
        break
      default:
        return NextResponse.json({ error: `Unknown resource type: ${type}` }, { status: 400 })
    }

    return NextResponse.json(data)
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
