import Link from 'next/link'
import { AlertTriangle } from 'lucide-react'
import { getConnections, getUsageReport } from '@/lib/usage/report'
import {
  ConnectionRow,
  DailyChart,
  EmptyRow,
  Panel,
  PROVIDERS,
  StatCard,
  featureLabel,
  formatCount,
  formatUsage,
  formatUsd,
  providerLabel,
  td,
  th,
} from './usage-parts'

export const metadata = {
  title: 'AI & API Usage | Everloop Admin',
  description: 'Track AI and third-party API usage and estimated cost',
}

const RANGES = [7, 30, 90] as const

export default async function UsagePage({ searchParams }: { searchParams: Promise<{ range?: string }> }) {
  const { range } = await searchParams
  const days = RANGES.find((r) => String(r) === range) ?? 30

  const [{ summary, topUsers, error }, connections] = await Promise.all([getUsageReport(days), getConnections()])
  const { totals, daily, providers, features } = summary

  const perDay = totals.cost / days
  const failureRate = totals.calls ? (totals.failures / totals.calls) * 100 : 0
  const servicesUsed = providers.filter((p) => p.calls > 0).length

  return (
    <div className="max-w-7xl mx-auto px-6 py-8 space-y-6">
      {/* Header + range toggle */}
      <div className="flex items-end justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-3xl font-serif text-parchment mb-2">AI &amp; API Usage</h1>
          <p className="text-parchment-muted text-sm">Requests and estimated spend across every paid service.</p>
        </div>
        <nav className="flex gap-1 rounded-lg border border-gold/10 p-1" aria-label="Date range">
          {RANGES.map((r) => (
            <Link
              key={r}
              href={`/admin/usage?range=${r}`}
              className={`px-3 py-1 rounded-md text-sm transition-colors ${
                r === days ? 'bg-gold/20 text-gold' : 'text-parchment-muted hover:text-parchment'
              }`}
            >
              {r} days
            </Link>
          ))}
        </nav>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-200 text-sm flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          {error}
        </div>
      )}

      {/* Headline numbers */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Estimated spend"
          value={formatUsd(totals.cost)}
          hint={totals.cost ? `≈ ${formatUsd(perDay * 30)} / month at this pace` : undefined}
          tone="text-gold"
        />
        <StatCard
          label="Requests"
          value={formatCount(totals.calls)}
          hint={`${servicesUsed} service${servicesUsed === 1 ? '' : 's'} used`}
        />
        <StatCard label="AI tokens" value={formatCount(totals.tokens)} hint="Input + output" />
        <StatCard
          label="Failed requests"
          value={formatCount(totals.failures)}
          hint={totals.calls ? `${failureRate.toFixed(1)}% of requests` : undefined}
          tone={failureRate > 5 ? 'text-red-300' : 'text-parchment'}
        />
      </div>

      <Panel title="Daily spend" subtitle={`Last ${days} days (UTC) · hover a bar for details`}>
        <DailyChart daily={daily} />
      </Panel>

      <div className="grid lg:grid-cols-5 gap-6 items-start">
        {/* By provider */}
        <Panel title="By service" className="lg:col-span-3">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gold/10">
                <th className={`${th} text-left`}>Service</th>
                <th className={`${th} text-right`}>Requests</th>
                <th className={`${th} text-left hidden sm:table-cell`}>Usage</th>
                <th className={`${th} text-right`}>Est. cost</th>
              </tr>
            </thead>
            <tbody>
              {providers.length === 0 && <EmptyRow colSpan={4}>No requests yet.</EmptyRow>}
              {providers.map((p) => {
                const share = totals.cost ? (p.cost / totals.cost) * 100 : 0
                return (
                  <tr key={p.provider} className="border-b border-gold/5">
                    <td className={td}>
                      <div className="flex items-center gap-2">
                        <span className={`w-2 h-2 rounded-full ${PROVIDERS[p.provider]?.color ?? 'bg-parchment-muted'}`} />
                        <span className="text-parchment">{providerLabel(p.provider)}</span>
                      </div>
                      <div className="mt-1.5 h-1 rounded-full bg-gold/10 overflow-hidden">
                        <div className={`h-full ${PROVIDERS[p.provider]?.color ?? 'bg-parchment-muted'}`} style={{ width: `${share}%` }} />
                      </div>
                    </td>
                    <td className={`${td} text-right tabular-nums text-parchment`}>
                      {formatCount(p.calls)}
                      {p.failures > 0 && <span className="block text-[10px] text-red-300">{formatCount(p.failures)} failed</span>}
                    </td>
                    <td className={`${td} text-parchment-muted hidden sm:table-cell`}>{formatUsage(p.tokens, p.units)}</td>
                    <td className={`${td} text-right tabular-nums text-parchment`}>{formatUsd(p.cost)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </Panel>

        {/* Connections */}
        <Panel title="Connections" subtitle="Live status and account balances" className="lg:col-span-2">
          <ul className="divide-y divide-gold/5">
            {connections.map((c) => (
              <ConnectionRow key={c.id} c={c} />
            ))}
          </ul>
        </Panel>
      </div>

      {/* By feature */}
      <Panel title="By feature" subtitle="Which parts of Everloop drive usage, most expensive first">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gold/10">
                <th className={`${th} text-left`}>Feature</th>
                <th className={`${th} text-left hidden sm:table-cell`}>Service</th>
                <th className={`${th} text-right`}>Requests</th>
                <th className={`${th} text-left hidden md:table-cell`}>Usage</th>
                <th className={`${th} text-right`}>Est. cost</th>
                <th className={`${th} text-right hidden md:table-cell`}>Avg / request</th>
              </tr>
            </thead>
            <tbody>
              {features.length === 0 && <EmptyRow colSpan={6}>Usage will appear here as features are used.</EmptyRow>}
              {features.map((f) => (
                <tr key={`${f.provider}:${f.feature}`} className="border-b border-gold/5 hover:bg-gold/5 transition-colors">
                  <td className={td}>
                    <span className="text-parchment">{featureLabel(f.feature)}</span>
                    {f.models.length > 0 && <span className="block text-[10px] text-parchment-muted">{f.models.join(', ')}</span>}
                  </td>
                  <td className={`${td} text-parchment-muted hidden sm:table-cell`}>{providerLabel(f.provider)}</td>
                  <td className={`${td} text-right tabular-nums text-parchment`}>
                    {formatCount(f.calls)}
                    {f.failures > 0 && <span className="block text-[10px] text-red-300">{formatCount(f.failures)} failed</span>}
                  </td>
                  <td className={`${td} text-parchment-muted hidden md:table-cell`}>{formatUsage(f.tokens, f.units)}</td>
                  <td className={`${td} text-right tabular-nums text-parchment`}>{formatUsd(f.cost)}</td>
                  <td className={`${td} text-right tabular-nums text-parchment-muted hidden md:table-cell`}>
                    {f.calls ? formatUsd(f.cost / f.calls) : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      {/* Top users */}
      <Panel title="Most active users" subtitle="Paid AI requests per user (from rate-limit log)">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-gold/10">
              <th className={`${th} text-left`}>User</th>
              <th className={`${th} text-right`}>Requests</th>
              <th className={`${th} text-right`}>Last request</th>
            </tr>
          </thead>
          <tbody>
            {topUsers.length === 0 && <EmptyRow colSpan={3}>No user requests in this period.</EmptyRow>}
            {topUsers.map((u) => (
              <tr key={u.userId} className="border-b border-gold/5">
                <td className={`${td} text-parchment`}>{u.username ?? <span className="text-parchment-muted">Unknown user</span>}</td>
                <td className={`${td} text-right tabular-nums text-parchment`}>{formatCount(u.requests)}</td>
                <td className={`${td} text-right text-parchment-muted`}>
                  {new Date(u.lastRequest).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Panel>

      <p className="text-xs text-parchment-muted">
        Costs are estimates from list prices in <code className="text-parchment-dark">lib/usage/pricing.ts</code>. Check each
        vendor&rsquo;s billing dashboard (links above) for exact charges.
      </p>
    </div>
  )
}
