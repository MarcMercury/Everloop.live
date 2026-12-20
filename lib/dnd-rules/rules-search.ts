/**
 * Full-text search over SRD rules + conditions. Open5E v2 can only filter
 * rules by name, so we fetch the (small, cached) corpus and rank locally.
 */

export interface RuleEntry {
  key: string
  name: string
  desc: string
  kind: 'rule' | 'condition'
  /** Document key, e.g. `srd-2014` / `srd-2024` */
  source: string
  /** Parent ruleset key, when known. */
  ruleset?: string
}

export interface RuleSearchHit {
  key: string
  name: string
  kind: RuleEntry['kind']
  source: string
  ruleset?: string
  score: number
  excerpt: string
}

/** Crude stem so "grapple", "grappled", "grappling" all hit "grappl". */
export function stem(word: string): string {
  const w = word.toLowerCase()
  if (w.length <= 4) return w
  for (const suffix of ['ing', 'ed', 'es', 's', 'e']) {
    if (w.endsWith(suffix) && w.length - suffix.length >= 4) return w.slice(0, -suffix.length)
  }
  return w
}

const STOPWORDS = new Set([
  'the', 'a', 'an', 'of', 'to', 'in', 'on', 'at', 'and', 'or', 'is', 'are', 'be', 'it', 'if',
  'how', 'what', 'does', 'do', 'can', 'i', 'you', 'my', 'for', 'with', 'when', 'get',
  'work', 'works', 'rule', 'rules', 'happen', 'happens',
])

export function tokenize(query: string): string[] {
  return Array.from(
    new Set(
      query
        .toLowerCase()
        .split(/[^a-z0-9']+/)
        .filter((t) => t.length >= 2 && !STOPWORDS.has(t))
        .map(stem),
    ),
  )
}

function countOccurrences(haystack: string, needle: string, cap: number): number {
  let n = 0
  let i = haystack.indexOf(needle)
  while (i !== -1 && n < cap) {
    n++
    i = haystack.indexOf(needle, i + needle.length)
  }
  return n
}

function excerptAround(text: string, needle: string, radius = 140): string {
  const flat = text.replace(/\s+/g, ' ').trim()
  const i = needle ? flat.toLowerCase().indexOf(needle) : -1
  if (i === -1) return flat.slice(0, radius * 2) + (flat.length > radius * 2 ? '…' : '')
  const start = Math.max(0, i - radius)
  const end = Math.min(flat.length, i + needle.length + radius)
  return `${start > 0 ? '…' : ''}${flat.slice(start, end)}${end < flat.length ? '…' : ''}`
}

/**
 * Ranks entries by query-token coverage (each matched token +20), then name
 * hits (+30 each), then body occurrences. Entries matching no token are
 * dropped. Conditions get a small boost as the most common table lookup.
 */
export function searchRuleCorpus(
  entries: RuleEntry[],
  query: string,
  opts: { limit?: number; source?: string } = {},
): RuleSearchHit[] {
  const tokens = tokenize(query)
  if (tokens.length === 0) return []
  const phrase = query.trim().toLowerCase()
  const limit = Math.max(1, Math.min(50, opts.limit ?? 10))

  const hits: RuleSearchHit[] = []
  for (const e of entries) {
    if (opts.source && e.source !== opts.source) continue
    const name = e.name.toLowerCase()
    const body = e.desc.toLowerCase()
    let score = 0
    let firstHit: string | null = null
    for (const t of tokens) {
      const inName = name.includes(t)
      const inBody = countOccurrences(body, t, 5)
      if (!inName && inBody === 0) continue
      firstHit ??= t
      score += 20 + (inName ? 30 : 0) + inBody
    }
    if (!firstHit) continue
    if (name === phrase) score += 100
    else if (name.includes(phrase)) score += 40
    else if (body.includes(phrase)) score += 8
    if (e.kind === 'condition') score += 3

    hits.push({
      key: e.key,
      name: e.name,
      kind: e.kind,
      source: e.source,
      ruleset: e.ruleset,
      score,
      excerpt: excerptAround(e.desc, body.includes(phrase) ? phrase : firstHit),
    })
  }
  return hits.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name)).slice(0, limit)
}
