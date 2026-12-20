// GET /api/srd/character                         → catalog of SRD classes, races, backgrounds, feats
// GET /api/srd/character?class=wizard&level=5&race=dwarf&subrace=hill-dwarf&background=acolyte
//   → normalized build options (hit dice, saves, skill choices, starting gear,
//     multiclass prereqs, level progression w/ slots, racial traits, background feature…)
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { parseQuery } from '@/lib/api/parse-body'
import { Dnd5eNotFoundError } from '@/lib/dnd5e-api'
import {
  getBackgroundOptions,
  getCatalog,
  getClassOptions,
  getRaceOptions,
  getSubraceOptions,
} from '@/lib/srd/character-options'

export const runtime = 'nodejs'

const index = z.string().trim().toLowerCase().regex(/^[a-z0-9-]+$/, 'must be a kebab-case SRD index')

const Query = z.object({
  class: index.optional(),
  level: z.coerce.number().int().min(1).max(20).default(1),
  race: index.optional(),
  subrace: index.optional(),
  background: index.optional(),
})

const CACHE = { 'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400' }

export async function GET(request: NextRequest) {
  const parsed = parseQuery(request.nextUrl.searchParams, Query)
  if (!parsed.ok) return parsed.response
  const q = parsed.data

  try {
    if (!q.class && !q.race && !q.subrace && !q.background) {
      return NextResponse.json(await getCatalog(), { headers: CACHE })
    }

    const [cls, race, subrace, background] = await Promise.all([
      q.class ? getClassOptions(q.class, q.level) : null,
      q.race ? getRaceOptions(q.race) : null,
      q.subrace ? getSubraceOptions(q.subrace) : null,
      q.background ? getBackgroundOptions(q.background) : null,
    ])

    const warnings: string[] = []
    if (race && subrace && subrace.race !== race.index) {
      warnings.push(`Subrace "${subrace.name}" belongs to ${subrace.race}, not ${race.index}.`)
    }

    return NextResponse.json(
      { class: cls, race, subrace, background, ...(warnings.length && { warnings }) },
      { headers: CACHE },
    )
  } catch (err) {
    if (err instanceof Dnd5eNotFoundError) {
      return NextResponse.json({ error: err.message, hint: 'GET /api/srd/character for valid indexes' }, { status: 404 })
    }
    return NextResponse.json(
      { error: 'Character options lookup failed', detail: err instanceof Error ? err.message : 'unknown' },
      { status: 502 },
    )
  }
}
