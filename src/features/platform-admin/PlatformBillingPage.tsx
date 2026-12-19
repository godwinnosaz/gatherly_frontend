import { useQuery } from '@tanstack/react-query'
import { CreditCard, TrendingUp, Wallet } from 'lucide-react'
import { Badge } from '../../shared/components/Badge'
import { ErrorState, LoadingIndicator } from '../../shared/components/Feedback'
import { PageHeader } from '../../shared/components/PageHeader'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../../shared/components/Table'
import { getPlatformBillingAnalytics, hasPlatformPermission } from './platform-admin-api'
import { usePlatformProfile } from './use-platform-profile'

const money = (value: number) => new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 }).format(Number(value) || 0)

export function PlatformBillingPage() {
  const profile = usePlatformProfile()
  const canRead = profile.data ? hasPlatformPermission(profile.data, 'platform.billing.read') : false
  const query = useQuery({
    queryKey: ['platform-billing-analytics', profile.data?.platform_user_id],
    queryFn: getPlatformBillingAnalytics,
    enabled: canRead,
    retry: false,
    refetchOnMount: 'always',
  })
  if (profile.isPending || profile.isFetching) return <LoadingIndicator label="Verifying platform access" />
  if (!profile.data || profile.isError) return <ErrorState title="Unable to verify platform access" message="Please sign in again." />
  if (!canRead) return <ErrorState title="Platform permission required" message="This account does not have platform.billing.read." />
  if (query.isPending) return <LoadingIndicator label="Loading billing analytics" />
  if (query.isError || !query.data) return <ErrorState title="Unable to load billing analytics" message={query.error instanceof Error ? query.error.message : 'Billing analytics are unavailable.'} />

  const data = query.data
  const maxRevenue = Math.max(1, ...data.monthly_revenue.map((item) => Number(item.revenue)))
  return (
    <div className="platform-admin-page">
      <PageHeader title="Revenue & billing analytics" description="Recorded payment performance, subscription portfolio and recurring revenue estimates across Gatherly." />
      <section className="platform-metrics">
        <article className="card platform-metric"><Wallet size={20} /><span>Lifetime successful revenue</span><strong>{money(data.summary.lifetime_successful_revenue)}</strong></article>
        <article className="card platform-metric"><TrendingUp size={20} /><span>Trailing 12-month revenue</span><strong>{money(data.summary.trailing_12_month_revenue)}</strong></article>
        <article className="card platform-metric"><CreditCard size={20} /><span>Successful transactions</span><strong>{Number(data.summary.successful_transactions).toLocaleString()}</strong><small>Of {Number(data.summary.total_transactions).toLocaleString()} recorded transactions</small></article>
      </section>
      <section className="card card--padded">
        <div className="platform-section-heading"><div><h2>Monthly collected revenue</h2><p>Successful payment transactions, based on payment date where available.</p></div><Badge tone="brand">12-month view</Badge></div>
        {data.monthly_revenue.length ? <div className="platform-revenue-chart" role="img" aria-label="Monthly collected revenue bar chart">
          {data.monthly_revenue.map((item) => <div className="platform-revenue-column" key={item.month}>
            <strong>{money(item.revenue)}</strong>
            <div className="platform-revenue-track"><span style={{ height: `${Math.max(3, Number(item.revenue) / maxRevenue * 100)}%` }} /></div>
            <small>{new Date(`${item.month}-01T00:00:00`).toLocaleDateString('en-NG', { month: 'short', year: '2-digit' })}</small>
          </div>)}
        </div> : <p className="settings-note">No successful payment transactions were recorded in the last 12 months.</p>}
      </section>
      <div className="platform-overview-columns">
        <section className="card card--padded">
          <h2>Transaction health</h2>
          <div className="platform-health-list">
            <div><span>Successful</span><strong>{data.summary.successful_transactions}</strong></div>
            <div><span>Pending</span><strong>{data.summary.pending_transactions}</strong></div>
            <div><span>Failed</span><strong>{data.summary.failed_transactions}</strong></div>
            <div><span>Cancelled</span><strong>{data.summary.cancelled_transactions}</strong></div>
          </div>
        </section>
        <section className="card card--padded">
          <h2>Revenue basis</h2>
          <p className="settings-note">{data.revenue_basis}</p>
          <p className="settings-note">Payment totals are based on transaction records in Gatherly. They are not a substitute for bank settlement reconciliation or accounting statements.</p>
        </section>
      </div>
      <section className="card card--padded">
        <div className="platform-section-heading"><h2>Subscription plans</h2><span>{data.plans.length} plan groups</span></div>
        {data.plans.length ? <Table><TableHead><TableRow><TableHeader>Plan</TableHeader><TableHeader>Organisations</TableHeader><TableHeader>Active</TableHeader><TableHeader>Trial</TableHeader><TableHeader>Past due</TableHeader><TableHeader>Estimated MRR</TableHeader></TableRow></TableHead><TableBody>{data.plans.map((plan) => <TableRow key={plan.plan_key}><TableCell><strong>{plan.plan_name}</strong><small>{plan.plan_key}</small></TableCell><TableCell>{plan.organisations}</TableCell><TableCell>{plan.active_subscriptions}</TableCell><TableCell>{plan.trial_subscriptions}</TableCell><TableCell>{plan.past_due_subscriptions}</TableCell><TableCell>{money(plan.estimated_monthly_recurring_revenue)}</TableCell></TableRow>)}</TableBody></Table> : <p className="settings-note">No subscription records were found.</p>}
      </section>
    </div>
  )
}
