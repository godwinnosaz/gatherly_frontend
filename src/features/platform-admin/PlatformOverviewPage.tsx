import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Activity, Building2, CreditCard, Users, WalletCards } from 'lucide-react'
import { Badge } from '../../shared/components/Badge'
import { ErrorState, LoadingIndicator } from '../../shared/components/Feedback'
import { Button } from '../../shared/components/Button'
import { PageHeader } from '../../shared/components/PageHeader'
import { getPlatformOverview, hasPlatformPermission } from './platform-admin-api'
import { usePlatformProfile } from './use-platform-profile'
import { exportPlatformCompanyReport } from './platform-report-export'

function money(value: number) {
  return new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 }).format(value || 0)
}

export function PlatformOverviewPage() {
  const profileQuery = usePlatformProfile()
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState('')
  const [exportedCount, setExportedCount] = useState<number | null>(null)
  async function handleExport() {
    setExporting(true)
    setExportError('')
    setExportedCount(null)
    try {
      const count = await exportPlatformCompanyReport()
      setExportedCount(count)
    } catch (error) {
      setExportError(error instanceof Error ? error.message : 'Unable to export company report.')
    } finally {
      setExporting(false)
    }
  }
  const profile = profileQuery.data
  const canReadOverview = profile ? hasPlatformPermission(profile, 'platform.overview.read') : false
  const overviewQuery = useQuery({
    queryKey: ['platform-overview', profile?.platform_user_id],
    queryFn: getPlatformOverview,
    enabled: canReadOverview,
    retry: false,
    refetchOnMount: 'always',
  })

  if (profileQuery.isPending || profileQuery.isFetching) return <LoadingIndicator label="Verifying platform owner access" />
  if (profileQuery.isError || !profile) {
    return <ErrorState title="Unable to verify platform access" message={profileQuery.error instanceof Error ? profileQuery.error.message : 'The platform profile could not be verified.'} />
  }
  if (!canReadOverview) return <ErrorState title="Platform permission required" message="This account does not have platform.overview.read." />

  const data = overviewQuery.data
  const org = data?.organizations
  const subs = data?.subscriptions

  return (
    <div className="platform-admin-page">
      <PageHeader title="Gatherly command centre" description="Company-wide visibility into organisations, platform adoption, subscriptions, payments and operational activity." />
      <section className="platform-export-bar">
        <div><strong>Company report</strong><span>Export platform metrics, every organisation, monthly revenue and plan performance as CSV.</span></div>
        <Button variant="secondary" disabled={exporting || overviewQuery.isPending} onClick={() => void handleExport()}>{exporting ? 'Preparing report…' : 'Export company report'}</Button>
      </section>
      {exportError ? <p className="form-control__error" role="alert">{exportError}</p> : null}
      {exportedCount !== null ? <p className="form-control__success" role="status">Company report prepared with {exportedCount.toLocaleString()} organisations.</p> : null}
      {overviewQuery.isError ? <ErrorState title="Unable to load platform metrics" message={overviewQuery.error instanceof Error ? overviewQuery.error.message : 'The platform metrics could not be loaded.'} /> : overviewQuery.isPending ? <LoadingIndicator label="Loading platform-wide metrics" /> : data ? (
        <>
          <div className="platform-overview-banner">
            <div><span className="platform-eyebrow">PLATFORM OWNER</span><h2>Welcome back, {profile.first_name}</h2><p>Here is the current operating picture for Gatherly.</p></div>
            <div className="platform-banner-meta"><Badge tone="brand">Live platform data</Badge><small>Updated {new Date(data.generated_at).toLocaleString()}</small></div>
          </div>
          <section className="platform-metrics" aria-label="Platform key metrics">
            <article className="card platform-metric"><Building2 size={20} /><span>Total organisations</span><strong>{Number(org?.total_organizations || 0).toLocaleString()}</strong><small>{org?.completed_onboarding || 0} completed onboarding</small></article>
            <article className="card platform-metric"><Activity size={20} /><span>Active organisations</span><strong>{Number(org?.active_organizations || 0).toLocaleString()}</strong><small>{org?.trial_organizations || 0} currently on trial</small></article>
            <article className="card platform-metric"><Users size={20} /><span>Registered members</span><strong>{Number(data.members.total_members || 0).toLocaleString()}</strong><small>{Number(data.members.active_members || 0).toLocaleString()} active members</small></article>
            <article className="card platform-metric"><Building2 size={20} /><span>Branches & campuses</span><strong>{Number(data.branches.total_branches || 0).toLocaleString()}</strong><small>{Number(data.branches.active_branches || 0).toLocaleString()} active branches</small></article>
            <article className="card platform-metric"><WalletCards size={20} /><span>Estimated monthly recurring revenue</span><strong>{money(data.estimated_monthly_recurring_revenue)}</strong><small>Active monthly subscriptions only</small></article>
            <article className="card platform-metric"><CreditCard size={20} /><span>Successful payments</span><strong>{Number(data.payments.successful_payments || 0).toLocaleString()}</strong><small>{money(Number(data.payments.successful_payment_value || 0))} recorded successful value</small></article>
          </section>
          <div className="platform-overview-columns">
            <section className="card card--padded">
              <h2>Organisation health</h2>
              <div className="platform-health-list">
                <div><span>Active</span><strong>{org?.active_organizations || 0}</strong></div>
                <div><span>Trial</span><strong>{org?.trial_organizations || 0}</strong></div>
                <div><span>Suspended</span><strong>{org?.suspended_organizations || 0}</strong></div>
                <div><span>Onboarding incomplete</span><strong>{org?.incomplete_onboarding || 0}</strong></div>
              </div>
              <Link className="platform-view-link" to="/platform/organizations">Open organisation directory →</Link>
            </section>
            <section className="card card--padded">
              <h2>Subscription portfolio</h2>
              <div className="platform-health-list">
                <div><span>Active subscriptions</span><strong>{subs?.active_subscriptions || 0}</strong></div>
                <div><span>Trial subscriptions</span><strong>{subs?.trial_subscriptions || 0}</strong></div>
                <div><span>Past due</span><strong>{subs?.past_due_subscriptions || 0}</strong></div>
                <div><span>Expired</span><strong>{subs?.expired_subscriptions || 0}</strong></div>
                <div><span>Cancelled</span><strong>{subs?.cancelled_subscriptions || 0}</strong></div>
              </div>
              {hasPlatformPermission(profile, 'platform.entitlements.manage') ? <Link className="platform-view-link" to="/platform/entitlements">Manage enterprise entitlements →</Link> : null}
            </section>
          </div>
        </>
      ) : null}
      <section className="card card--padded">
        <h2>Company administration</h2>
        <p className="settings-note">Platform administration is separate from church workspaces. Use the dedicated tools below to govern the Gatherly service and review privileged actions.</p>
        <div className="platform-quick-links">
          {hasPlatformPermission(profile, 'platform.organizations.read') ? <Link to="/platform/organizations"><Building2 size={18} /><span><strong>Churches & organisations</strong><small>Profiles, branches, administrators, usage and billing records</small></span></Link> : null}
          {hasPlatformPermission(profile, 'platform.admins.read') || hasPlatformPermission(profile, 'platform.admins.manage') ? <Link to="/platform/admins"><Users size={18} /><span><strong>Platform administrators</strong><small>Internal access and permissions</small></span></Link> : null}
          {hasPlatformPermission(profile, 'platform.billing.read') ? <Link to="/platform/billing"><Activity size={18} /><span><strong>Revenue & billing</strong><small>Payment performance and subscription analytics</small></span></Link> : null}
          {hasPlatformPermission(profile, 'platform.support.read') ? <Link to="/platform/support"><Activity size={18} /><span><strong>Customer support</strong><small>Church requests, assignments and replies</small></span></Link> : null}
          {hasPlatformPermission(profile, 'platform.diagnostics.read') ? <Link to="/platform/diagnostics"><Activity size={18} /><span><strong>System health</strong><small>API, database and schema diagnostics</small></span></Link> : null}
          {hasPlatformPermission(profile, 'platform.audit.read') ? <Link to="/platform/audit-logs"><Activity size={18} /><span><strong>Audit logs</strong><small>Security and administrative activity</small></span></Link> : null}
        </div>
      </section>
      <section className="card card--padded">
        <h2>Signed-in company account</h2>
        <dl className="settings-detail-list">
          <div><dt>Name</dt><dd>{profile.first_name} {profile.last_name}</dd></div>
          <div><dt>Email</dt><dd>{profile.email}</dd></div>
          <div><dt>Role</dt><dd><Badge>{profile.role === 'platform_owner' ? 'Platform Owner' : 'Platform Administrator'}</Badge></dd></div>
          <div><dt>Account status</dt><dd>{profile.status}</dd></div>
        </dl>
      </section>
    </div>
  )
}
