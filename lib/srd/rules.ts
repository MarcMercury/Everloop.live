import 'server-only'
import { getConditions, listAllRules, SRD_2014, SRD_2024 } from '@/lib/open5e'
import type { RuleEntry } from '@/lib/dnd-rules/rules-search'

const SRD_SOURCES = new Set([SRD_2014, SRD_2024])

/** Open5E rule keys encode the document: `srd_…` (2014) or `srd-2024_…`. */
function ruleSource(key: string): string {
  return key.startsWith('srd-2024_') ? SRD_2024 : SRD_2014
}

/**
 * SRD 5.1 + 5.2 rules and conditions as one searchable corpus. Both upstream
 * fetches are cached for 24h by Next, so repeated calls are cheap.
 */
export async function loadRuleCorpus(): Promise<RuleEntry[]> {
  const [rules, conditions] = await Promise.all([listAllRules('srd'), getConditions()])

  const ruleEntries: RuleEntry[] = rules.map((r) => ({
    key: r.key,
    name: r.name,
    desc: r.desc,
    kind: 'rule',
    source: ruleSource(r.key),
    ruleset: r.ruleset,
  }))

  const conditionEntries: RuleEntry[] = conditions.results.flatMap((c) =>
    c.descriptions
      .filter((d) => SRD_SOURCES.has(d.document))
      .map<RuleEntry>((d) => ({
        key: c.key,
        name: c.name,
        desc: d.desc,
        kind: 'condition',
        source: d.document,
      })),
  )

  return [...conditionEntries, ...ruleEntries]
}
