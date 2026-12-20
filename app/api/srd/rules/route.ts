// GET /api/srd/rules?q=grapple            → ranked rules + conditions (excerpts)
// GET /api/srd/rules?key=srd_attacking_grappling → one entry, full text
// Optional: source=srd-2014|srd-2024, kind=rule|condition, limit (1–50)
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { parseQuery } from '@/lib/api/parse-body'
import { loadRuleCorpus } from '@/lib/srd/rules'
import { searchRuleCorpus } from '@/lib/dnd-rules/rules-search'

export const runtime = 'nodejs'

const Query = z.object({
  q: z.string().trim().max(120).optional(),
  key: z.string().trim().max(120).optional(),
  source: z.enum(['srd-2014', 'srd-2024']).optional(),
  kind: z.enum(['rule', 'condition']).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(10),
})

const CACHE = { 'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400' }

export async function GET(request: NextRequest) {
  const parsed = parseQuery(request.nextUrl.searchParams, Query)
  if (!parsed.ok) return parsed.response
  const { q, key, source, kind, limit } = parsed.data
  if (!q && !key) {
    return NextResponse.json({ error: 'Provide q (search text) or key (exact entry)' }, { status: 400 })
  }

  try {
    const corpus = (await loadRuleCorpus()).filter((e) => !kind || e.kind === kind)

    if (key) {
      const entries = corpus.filter((e) => e.key === key && (!source || e.source === source))
      if (entries.length === 0) return NextResponse.json({ error: `No rule or condition with key "${key}"` }, { status: 404 })
      return NextResponse.json({ results: entries }, { headers: CACHE })
    }

    const results = searchRuleCorpus(corpus, q!, { limit, source })
    return NextResponse.json({ query: q, count: results.length, results }, { headers: CACHE })
  } catch (err) {
    return NextResponse.json(
      { error: 'Rules lookup failed', detail: err instanceof Error ? err.message : 'unknown' },
      { status: 502 },
    )
  }
}
