import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, Building2, ExternalLink, Users, WalletCards } from 'lucide-react'
import { Badge } from '../../shared/components/Badge'
import { Button } from '../../shared/components/Button'
import { EmptyState, ErrorState, LoadingIndicator } from '../../shared/components/Feedback'
import { Input, Select } from '../../shared/components/FormControls'
import { PageHeader } from '../../shared/components/PageHeader'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../../shared/components/Table'
import {
  PLATFORM_PAGE_SIZE,
  getPlatformOrganization,
  getPlatformOrganizations,
  changePlatformOrganizationStatus,
  hasPlatformPermission,
} from './platform-admin-api'
import { usePlatformProfile } from './use-platform-profile'

function money(value: unknown) {
  return new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 })
    .format(Number(value) || 0)
}

function statusTone(status: string | null | undefined): 'brand' | 'danger' | 'warning' | 'neutral' {
  if (status === 'active' || status === 'successful') return 'brand'
  if (status === 'suspended' || status === 'expired' || status === 'failed') return 'danger'
  if (status === 'trial' || status === 'past_due' || status === 'pending') return 'warning'
  return 'neutral'
}

function OrganizationDirectory() {
  const profileQuery = usePlatformProfile()
  const [searchDraft, setSearchDraft] = useState('')
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [offset, setOffset] = useState(0)
  const profile = profileQuery.data
  const canRead = profile ? hasPlatformPermission(profile, 'platform.organizations.read') : false
  const query = useQuery({
    queryKey: ['platform-organizations', profile?.platform_user_id, offset, search, status],
    queryFn: () => getPlatformOrganizations({ limit: PLATFORM_PAGE_SIZE, offset, search, status }),
    enabled: canRead,
    retry: false,
  })

  if (profileQuery.isPending || profileQuery.isFetching) return <LoadingIndicator label="Verifying platform access" />
  if (profileQuery.isError || !profile) return <ErrorState title="Unable to verify platform access" message="Please sign in again." />
  if (!canRead) return <ErrorState title="Platform permission required" message="This account does not have platform.organizations.read." />

  return (
    <div className="platform-admin-page">
      <PageHeader title="Churches & organisations" description="A platform-wide directory of every onboarded church, fellowship and child organisation." />
      <section className="card card--padded" aria-label="Search organisations">
        <form className="platform-directory-filters" onSubmit={(event) => { event.preventDefault(); setSearch(searchDraft.trim()); setOffset(0) }}>
          <Input id="platform-org-search" label="Search organisations" placeholder="Name, email, location, slug or tenant ID" value={searchDraft} onChange={(event) => setSearchDraft(event.target.value)} />
          <Select id="platform-org-status" label="Organisation status" value={status} onChange={(event) => { setStatus(event.target.value); setOffset(0) }}>
            <option value="">All statuses</option>
            <option value="active">Active</option>
            <option value="trial">Trial</option>
            <option value="suspended">Suspended</option>
          </Select>
          <Button type="submit">Search</Button>
          <Button type="button" variant="secondary" onClick={() => { setSearchDraft(''); setSearch(''); setStatus(''); setOffset(0) }}>Clear</Button>
        </form>
      </section>
      <section className="card card--padded" aria-label="Organisation directory">
        <div className="platform-section-heading">
          <div><h2>All organisations</h2><p>{query.data ? `${query.data.pagination.total.toLocaleString()} organisation records` : 'Organisation records and subscription health'}</p></div>
          <Button type="button" variant="secondary" onClick={() => void query.refetch()} disabled={query.isFetching}>Refresh</Button>
        </div>
        {query.isError ? <ErrorState title="Unable to load organisations" message={query.error instanceof Error ? query.error.message : 'The organisation directory could not be loaded.'} /> : query.isPending ? <LoadingIndicator label="Loading organisations" /> : query.data?.items.length ? (
          <>
            <Table className="platform-org-table">
              <TableHead><TableRow><TableHeader>Organisation</TableHeader><TableHeader>Location</TableHeader><TableHeader>Subscription</TableHeader><TableHeader>Members</TableHeader><TableHeader>Branches</TableHeader><TableHeader>Onboarding</TableHeader><TableHeader>Status</TableHeader><TableHeader>Joined</TableHeader><TableHeader> </TableHeader></TableRow></TableHead>
              <TableBody>
                {query.data.items.map((org) => (
                  <TableRow key={org.tenant_id}>
                    <TableCell><strong>{org.name}</strong><small>{org.owner_name ? `Owner: ${org.owner_name}` : (org.contact_email || org.slug)}</small><small>{org.owner_email || org.contact_email || ''}</small><small className="platform-id">{org.tenant_id}</small></TableCell>
                    <TableCell>{org.location || '—'}</TableCell>
                    <TableCell>{org.plan_name || org.plan_key || 'Not assigned'}<small>{org.subscription_status || 'No subscription record'}</small></TableCell>
                    <TableCell>{Number(org.member_count || 0).toLocaleString()}</TableCell>
                    <TableCell>{Number(org.branch_count || 0).toLocaleString()}</TableCell>
                    <TableCell>{org.onboarding_completed ? <Badge tone="brand">Completed</Badge> : <Badge tone="warning">Step {org.onboarding_step}</Badge>}</TableCell>
                    <TableCell><Badge tone={statusTone(org.status)}>{org.status}</Badge></TableCell>
                    <TableCell><time>{new Date(org.created_at).toLocaleDateString()}</time></TableCell>
                    <TableCell><Link className="platform-view-link" to={`/platform/organizations/${encodeURIComponent(org.tenant_id)}`}>View details <ExternalLink size={14} /></Link></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <div className="settings-actions">
              <Button variant="secondary" disabled={offset === 0 || query.isFetching} onClick={() => setOffset((value) => Math.max(0, value - PLATFORM_PAGE_SIZE))}>Previous</Button>
              <span>Showing {offset + 1}–{offset + query.data.items.length} of {query.data.pagination.total}</span>
              <Button variant="secondary" disabled={!query.data.pagination.has_more || query.isFetching} onClick={() => setOffset((value) => value + PLATFORM_PAGE_SIZE)}>Next</Button>
            </div>
          </>
        ) : <EmptyState title="No organisations found" description="Try clearing the search or selecting a different status." />}
      </section>
    </div>
  )
}

function OrganizationDetails({ tenantId }: { tenantId: string }) {
  const profileQuery = usePlatformProfile()
  const queryClient = useQueryClient()
  const [statusAction, setStatusAction] = useState<'suspend' | 'reactivate' | null>(null)
  const [statusReason, setStatusReason] = useState('')
  const statusMutation = useMutation({
    mutationFn: ({ action, reason }: { action: 'suspend-organization' | 'reactivate-organization'; reason: string }) => changePlatformOrganizationStatus(tenantId, action, reason),
    onSuccess: async () => {
      setStatusAction(null)
      setStatusReason('')
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['platform-organization', tenantId] }),
        queryClient.invalidateQueries({ queryKey: ['platform-organizations'] }),
        queryClient.invalidateQueries({ queryKey: ['platform-overview'] }),
      ])
    },
  })
  const canRead = profileQuery.data ? hasPlatformPermission(profileQuery.data, 'platform.organizations.read') : false
  const query = useQuery({
    queryKey: ['platform-organization', tenantId],
    queryFn: () => getPlatformOrganization(tenantId),
    enabled: canRead && Boolean(tenantId),
    retry: false,
  })
  if (profileQuery.isPending || profileQuery.isFetching || query.isPending) return <LoadingIndicator label="Loading organisation profile" />
  if (!canRead) return <ErrorState title="Platform permission required" message="This account does not have platform.organizations.read." />
  if (query.isError || !query.data) return <ErrorState title="Unable to load organisation" message={query.error instanceof Error ? query.error.message : 'The organisation profile could not be loaded.'} />
  const org = query.data as Record<string, any>
  const usage = org.usage || {}
  const branches = Array.isArray(org.branches) ? org.branches : []
  const admins = Array.isArray(org.administrators) ? org.administrators : []
  const payments = Array.isArray(org.recent_payments) ? org.recent_payments : []

  return (
    <div className="platform-admin-page">
      <Link className="platform-back-link" to="/platform/organizations"><ArrowLeft size={16} /> Back to organisations</Link>
      <PageHeader title={String(org.name || 'Organisation profile')} description={`Platform record • ${org.tenant_id}`} />
      <div className="platform-detail-grid">
        <section className="card card--padded platform-detail-main">
          <div className="platform-section-heading"><h2>Organisation profile</h2><Badge tone={statusTone(org.status)}>{String(org.status || 'unknown')}</Badge></div>
          <dl className="structure-details">
            <div><dt>Organisation name</dt><dd>{org.name || '—'}</dd></div>
            <div><dt>Primary owner</dt><dd>{org.owner_name || 'Not linked'}{org.owner_email ? ` (${org.owner_email})` : ''}</dd></div>
            <div><dt>Slug</dt><dd>{org.slug || '—'}</dd></div>
            <div><dt>Ministry type</dt><dd>{org.ministry_type || '—'}</dd></div>
            <div><dt>Denomination</dt><dd>{org.denomination || '—'}</dd></div>
            <div><dt>Location</dt><dd>{org.location || '—'}</dd></div>
            <div><dt>Contact email</dt><dd>{org.contact_email || '—'}</dd></div>
            <div><dt>Contact phone</dt><dd>{org.contact_phone || '—'}</dd></div>
            <div><dt>Website</dt><dd>{org.website || '—'}</dd></div>
            <div><dt>Created</dt><dd>{org.created_at ? new Date(org.created_at).toLocaleString() : '—'}</dd></div>
            <div><dt>Last updated</dt><dd>{org.updated_at ? new Date(org.updated_at).toLocaleString() : '—'}</dd></div>
            <div><dt>Parent organisation</dt><dd>{org.parent_tenant_id || 'None (main organisation)'}</dd></div>
            <div><dt>Onboarding</dt><dd>{org.onboarding_completed ? 'Completed' : `In progress — step ${org.onboarding_step || 1}`}</dd></div>
          </dl>
        </section>
        <section className="card card--padded">
          <h2>Subscription & billing</h2>
          <dl className="settings-detail-list">
            <div><dt>Plan</dt><dd>{org.plan_name || org.plan_key || 'Not assigned'}</dd></div>
            <div><dt>Subscription status</dt><dd><Badge tone={statusTone(org.subscription_status)}>{org.subscription_status || 'Not created'}</Badge></dd></div>
            <div><dt>Billing frequency</dt><dd>{org.billing_frequency || '—'}</dd></div>
            <div><dt>Monthly plan price</dt><dd>{org.monthly_price == null ? '—' : money(org.monthly_price)}</dd></div>
            <div><dt>Annual plan price</dt><dd>{org.annual_price == null ? '—' : money(org.annual_price)}</dd></div>
            <div><dt>Trial ends</dt><dd>{org.trial_ends_at || '—'}</dd></div>
            <div><dt>Current period ends</dt><dd>{org.current_period_ends_at || '—'}</dd></div>
            <div><dt>Network billing</dt><dd>{org.network_billing_mode || 'None'}</dd></div>
            <div><dt>Branch allowance</dt><dd>{org.branch_limit ?? '—'}</dd></div>
            <div><dt>Member allowance</dt><dd>{org.member_limit ?? '—'}</dd></div>
          </dl>
        </section>
      </div>
      <section className="platform-metrics">
        <article className="card platform-metric"><Users size={19} /><span>Total users</span><strong>{Number(usage.user_count || 0).toLocaleString()}</strong></article>
        <article className="card platform-metric"><Users size={19} /><span>Members</span><strong>{Number(usage.member_count || 0).toLocaleString()}</strong><small>{Number(usage.active_member_count || 0).toLocaleString()} active</small></article>
        <article className="card platform-metric"><Building2 size={19} /><span>Branches</span><strong>{branches.length.toLocaleString()}</strong></article>
        <article className="card platform-metric"><WalletCards size={19} /><span>Finance records</span><strong>{Number(usage.finance_transaction_count || 0).toLocaleString()}</strong></article>
      </section>
      <section className="card card--padded">
        <div className="platform-section-heading"><h2>Branches & campuses</h2><span>{branches.length} records</span></div>
        {branches.length ? <Table><TableHead><TableRow><TableHeader>Name</TableHeader><TableHeader>Location</TableHeader><TableHeader>Status</TableHeader><TableHeader>Created</TableHeader></TableRow></TableHead><TableBody>{branches.map((branch: any) => <TableRow key={branch.branch_id}><TableCell>{branch.name}<small>{branch.branch_id}</small></TableCell><TableCell>{branch.location || branch.address || '—'}</TableCell><TableCell><Badge tone={statusTone(branch.status)}>{branch.status}</Badge></TableCell><TableCell>{branch.created_at ? new Date(branch.created_at).toLocaleDateString() : '—'}</TableCell></TableRow>)}</TableBody></Table> : <p className="settings-note">No branches are registered for this organisation.</p>}
      </section>
      <section className="card card--padded">
        <div className="platform-section-heading"><h2>Church administrators</h2><span>{admins.length} accounts</span></div>
        {admins.length ? <Table><TableHead><TableRow><TableHeader>Name</TableHeader><TableHeader>Email</TableHeader><TableHeader>Role</TableHeader><TableHeader>Status</TableHeader><TableHeader>Last login</TableHeader></TableRow></TableHead><TableBody>{admins.map((admin: any) => <TableRow key={admin.user_id}><TableCell>{admin.name}</TableCell><TableCell>{admin.email}</TableCell><TableCell>{admin.role}</TableCell><TableCell><Badge tone={statusTone(admin.status)}>{admin.status}</Badge></TableCell><TableCell>{admin.last_login || 'Never recorded'}</TableCell></TableRow>)}</TableBody></Table> : <p className="settings-note">No church administrator accounts were found.</p>}
      </section>
      <section className="card card--padded">
        <div className="platform-section-heading"><h2>Recent payment transactions</h2><span>Latest {payments.length}</span></div>
        {payments.length ? <Table><TableHead><TableRow><TableHeader>Date</TableHeader><TableHeader>Reference</TableHeader><TableHeader>Plan</TableHeader><TableHeader>Amount</TableHeader><TableHeader>Gateway</TableHeader><TableHeader>Status</TableHeader></TableRow></TableHead><TableBody>{payments.map((payment: any) => <TableRow key={payment.payment_id}><TableCell>{payment.created_at ? new Date(payment.created_at).toLocaleDateString() : '—'}</TableCell><TableCell>{payment.transaction_ref}</TableCell><TableCell>{payment.plan_key} / {payment.billing_frequency}</TableCell><TableCell>{money(payment.amount)}</TableCell><TableCell>{payment.gateway || '—'}</TableCell><TableCell><Badge tone={statusTone(payment.status)}>{payment.status}</Badge></TableCell></TableRow>)}</TableBody></Table> : <p className="settings-note">No payment transactions are recorded for this organisation.</p>}
      </section>
      {(profileQuery.data && (
        (org.status === 'suspended' && hasPlatformPermission(profileQuery.data, 'platform.organizations.reactivate'))
        || (org.status !== 'suspended' && (hasPlatformPermission(profileQuery.data, 'platform.organizations.suspend') || hasPlatformPermission(profileQuery.data, 'platform.organizations.reactivate')))
      )) ? <section className="card card--padded platform-organisation-controls">
        <div className="platform-section-heading"><div><h2>Organisation access controls</h2><p>Suspension blocks organisation sign-in and authenticated tenant API access. Every change is recorded in the platform audit log.</p></div><Badge tone={org.status === 'suspended' ? 'danger' : 'brand'}>{org.status === 'suspended' ? 'Suspended' : 'Active access'}</Badge></div>
        {org.status === 'suspended' && hasPlatformPermission(profileQuery.data, 'platform.organizations.reactivate') ? <Button type="button" onClick={() => { setStatusAction('reactivate'); setStatusReason(''); statusMutation.reset() }}>Prepare reactivation</Button> : null}
        {org.status !== 'suspended' && hasPlatformPermission(profileQuery.data, 'platform.organizations.suspend') ? <Button type="button" variant="secondary" onClick={() => { setStatusAction('suspend'); setStatusReason(''); statusMutation.reset() }}>Suspend organisation</Button> : null}
        {statusAction ? <div className="platform-status-confirm" role="group" aria-label={statusAction === 'suspend' ? 'Confirm organisation suspension' : 'Confirm organisation reactivation'}>
          <h3>{statusAction === 'suspend' ? 'Confirm suspension' : 'Confirm reactivation'}</h3>
          <p>{statusAction === 'suspend' ? 'The organisation will lose access to its Gatherly workspace until reactivated. Its data will not be deleted.' : 'The organisation will regain access. Its previous active or trial status will be restored where available.'}</p>
          <Input id="platform-org-status-reason" label="Reason (minimum 10 characters)" value={statusReason} onChange={(event) => setStatusReason(event.target.value)} placeholder="Record the reason for this action" />
          {statusMutation.isError ? <p className="form-control__error" role="alert">{statusMutation.error instanceof Error ? statusMutation.error.message : 'Unable to update organisation status.'}</p> : null}
          {statusMutation.isSuccess ? <p className="form-control__success" role="status">Organisation status updated.</p> : null}
          <div className="settings-actions">
            <Button disabled={statusReason.trim().length < 10 || statusMutation.isPending} onClick={() => statusMutation.mutate({ action: statusAction === 'suspend' ? 'suspend-organization' : 'reactivate-organization', reason: statusReason.trim() })}>{statusMutation.isPending ? 'Applying…' : statusAction === 'suspend' ? 'Confirm suspension' : 'Confirm reactivation'}</Button>
            <Button type="button" variant="secondary" disabled={statusMutation.isPending} onClick={() => setStatusAction(null)}>Cancel</Button>
          </div>
        </div> : null}
      </section> : null}
    </div>
  )
}

export function PlatformOrganizationsPage() {
  const { tenantId } = useParams()
  return tenantId ? <OrganizationDetails tenantId={tenantId} /> : <OrganizationDirectory />
}
