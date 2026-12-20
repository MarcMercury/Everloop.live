// GET /api/srd/treasure?level=5&count=3
//   level  party level 1–20 (drives rarity tier)   count 1–10 (default 1)
//   scope  srd-2014 (default) | srd-2024 | srd | all | <doc keys>
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { parseQuery } from '@/lib/api/parse-body'
import { buildTreasure } from '@/lib/srd/quest-tools'
import { raritiesForLevel, tierForLevel } from '@/lib/dnd-rules/treasure'

export const runtime = 'nodejs'

const Query = z.object({
  level: z.coerce.number().int().min(1).max(20),
  count: z.coerce.number().int().min(1).max(10).default(1),
  scope: z.string().regex(/^[a-z0-9,-]+$/).default('srd-2014'),
})

export async function GET(request: NextRequest) {
  const parsed = parseQuery(request.nextUrl.searchParams, Query)
  if (!parsed.ok) return parsed.response
  const { level, count, scope } = parsed.data

  try {
    const items = await buildTreasure({ level, count, scope })
    return NextResponse.json(
      {
        level,
        tier: tierForLevel(level),
        eligibleRarities: raritiesForLevel(level),
        items,
      },
      { headers: { 'Cache-Control': 'no-store' } },
    )
  } catch (err) {
    return NextResponse.json(
      { error: 'Treasure roll failed', detail: err instanceof Error ? err.message : 'unknown' },
      { status: 502 },
    )
  }
}
