/**
 * Pure rollups for the Admin → Usage dashboard. Input rows come from the
 * `admin_api_cost_summary` RPC (one row per day/provider/feature/model).
 */

export interface CostSummaryRow {
  day: string
  provider: string
  feature: string
  model: string | null
  unit_type: string | null
  calls: number
  failures: number
  input_tokens: number
  output_tokens: number
  units: number
  cost_usd: number
}

export interface UsageTotals {
  cost: number
  calls: number
  failures: number
  tokens: number
}

export interface ProviderUsage extends UsageTotals {
  provider: string
  /** Non-token usage, e.g. { images: 12, credits: 300 }. */
  units: Record<string, number>
}

export interface FeatureUsage extends UsageTotals {
  feature: string
  provider: string
  models: string[]
  units: Record<string, number>
}

export interface UsageSummary {
  totals: UsageTotals
  daily: Array<{ day: string; cost: number; calls: number }>
  providers: ProviderUsage[]
  features: FeatureUsage[]
}

const byCostThenCalls = (a: UsageTotals, b: UsageTotals) => b.cost - a.cost || b.calls - a.calls

function add(target: UsageTotals, row: CostSummaryRow): void {
  target.cost += Number(row.cost_usd) || 0
  target.calls += Number(row.calls) || 0
  target.failures += Number(row.failures) || 0
  target.tokens += (Number(row.input_tokens) || 0) + (Number(row.output_tokens) || 0)
}

function addUnits(units: Record<string, number>, row: CostSummaryRow): void {
  const amount = Number(row.units) || 0
  if (row.unit_type && amount) units[row.unit_type] = (units[row.unit_type] ?? 0) + amount
}

/** Last `days` UTC dates ending today, oldest first (YYYY-MM-DD). */
export function dayRange(days: number, now = new Date()): string[] {
  const end = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  return Array.from({ length: days }, (_, i) => new Date(end - (days - 1 - i) * 86_400_000).toISOString().slice(0, 10))
}

export function summarizeUsage(rows: CostSummaryRow[], days: number, now = new Date()): UsageSummary {
  const totals: UsageTotals = { cost: 0, calls: 0, failures: 0, tokens: 0 }
  const daily = new Map(dayRange(days, now).map((day) => [day, { day, cost: 0, calls: 0 }]))
  const providers = new Map<string, ProviderUsage>()
  const features = new Map<string, FeatureUsage>()

  for (const row of rows) {
    add(totals, row)

    const d = daily.get(String(row.day).slice(0, 10))
    if (d) {
      d.cost += Number(row.cost_usd) || 0
      d.calls += Number(row.calls) || 0
    }

    let p = providers.get(row.provider)
    if (!p) {
      p = { provider: row.provider, cost: 0, calls: 0, failures: 0, tokens: 0, units: {} }
      providers.set(row.provider, p)
    }
    add(p, row)
    addUnits(p.units, row)

    const key = `${row.provider}:${row.feature}`
    let f = features.get(key)
    if (!f) {
      f = { feature: row.feature, provider: row.provider, models: [], cost: 0, calls: 0, failures: 0, tokens: 0, units: {} }
      features.set(key, f)
    }
    add(f, row)
    addUnits(f.units, row)
    if (row.model && !f.models.includes(row.model)) f.models.push(row.model)
  }

  return {
    totals,
    daily: [...daily.values()],
    providers: [...providers.values()].sort(byCostThenCalls),
    features: [...features.values()].sort(byCostThenCalls),
  }
}
