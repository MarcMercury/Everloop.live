// GET /api/srd/encounter?levels=3,3,4,5&difficulty=hard&environment=swamp&type=undead
//   levels       comma-separated PC levels (or use level + party_size)
//   difficulty   easy | medium | hard | deadly
//   environment  Open5E environment keys, any-of (see /api/open5e?type=environments)
//   type         creature type keys, any-of (e.g. undead,aberration)
//   suggestions  1–10 (default 3)   max_monsters 1–20 (default 8)
//   scope        srd-2014 (default) | srd-2024 | srd | all | <doc keys>
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { parseQuery } from '@/lib/api/parse-body'
import { buildEncounters } from '@/lib/srd/quest-tools'

export const runtime = 'nodejs'

const csv = z
  .string()
  .regex(/^[a-z0-9_,-]+$/i, 'comma-separated keys only')
  .transform((s) => s.split(',').map((x) => x.trim().toLowerCase()).filter(Boolean))

const Query = z
  .object({
    levels: z
      .string()
      .regex(/^\d{1,2}(,\d{1,2}){0,9}$/, 'levels must be 1–10 comma-separated numbers')
      .transform((s) => s.split(',').map(Number))
      .optional(),
    level: z.coerce.number().int().min(1).max(20).optional(),
    party_size: z.coerce.number().int().min(1).max(10).default(4),
    difficulty: z.enum(['easy', 'medium', 'hard', 'deadly']).default('medium'),
    environment: csv.optional(),
    type: csv.optional(),
    suggestions: z.coerce.number().int().min(1).max(10).default(3),
    max_monsters: z.coerce.number().int().min(1).max(20).default(8),
    scope: z.string().regex(/^[a-z0-9,-]+$/).default('srd-2014'),
  })
  .refine((q) => q.levels || q.level, { message: 'Provide levels=… or level=…', path: ['levels'] })
  .refine((q) => !q.levels || q.levels.every((l) => l >= 1 && l <= 20), {
    message: 'each level must be 1–20',
    path: ['levels'],
  })

export async function GET(request: NextRequest) {
  const parsed = parseQuery(request.nextUrl.searchParams, Query)
  if (!parsed.ok) return parsed.response
  const q = parsed.data
  const levels = q.levels ?? Array.from({ length: q.party_size }, () => q.level!)

  try {
    const result = await buildEncounters({
      levels,
      difficulty: q.difficulty,
      environments: q.environment,
      types: q.type,
      suggestions: q.suggestions,
      maxMonsters: q.max_monsters,
      scope: q.scope,
    })
    return NextResponse.json(
      {
        party: { levels, difficulty: q.difficulty },
        ...result,
        ...(result.encounters.length === 0 && {
          hint: result.candidatePool === 0
            ? 'No creatures match those environment/type filters — loosen them or set scope=all.'
            : 'No combination landed in that band — try another difficulty, more max_monsters, or fewer filters.',
        }),
      },
      { headers: { 'Cache-Control': 'no-store' } },
    )
  } catch (err) {
    return NextResponse.json(
      { error: 'Encounter generation failed', detail: err instanceof Error ? err.message : 'unknown' },
      { status: 502 },
    )
  }
}
