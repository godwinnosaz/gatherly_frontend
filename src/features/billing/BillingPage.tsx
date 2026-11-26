import {
  ArrowUpRight,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useSearchParams } from 'react-router-dom'
import { ApiError } from '../../shared/api/api-error'
import { useTenantAuth } from '../../shared/auth/AuthProviders'
import { Badge } from '../../shared/components/Badge'
import { Button } from '../../shared/components/Button'
import { EmptyState, ErrorState, LoadingIndicator } from '../../shared/components/Feedback'
import { Input, Select } from '../../shared/components/FormControls'
import { Modal } from '../../shared/components/Modal'
import { PageHeader } from '../../shared/components/PageHeader'
import {
  billingEntitlementsQueryKey,
  billingHistoryQueryKey,
  billingQueryKey,
  billingStatusQueryKey,
  networkBillingQueryKey,
  cancelSubscription,
  confirmNetworkBillingTransition,
  detachNetworkBranch,
  inviteNetworkBranchAdministrator,
  initializeCheckout,
  previewNetworkBillingTransition,
  setNetworkBranchBillingMode,
  verifyPayment,
  type BillingAmount,
  type BillingFrequency,
  type BillingPlan,
  type BranchAdministratorInvitation,
  type NetworkBillingBranch,
  type NetworkBillingMode,
  type NetworkTransitionPreview,
  type SubscriptionStatus,
} from './billing-api'
import {
  useBillingEntitlements,
  useBillingHistory,
  useBillingPlans,
  useBillingStatus,
  useNetworkBilling,
} from './use-billing'

const billingViewRoles = [
  'super_admin',
  'pastor',
  'fellowship_admin',
  'fellowship_coordinator',
  'platform_admin',
]
const billingManageRoles = ['super_admin', 'fellowship_admin', 'platform_admin']
const networkManageRoles = ['super_admin', 'fellowship_coordinator', 'platform_admin']

function formatDate(value: string | null | undefined): string {
  if (!value) return 'Not provided by the API'
  const parsed = new Date(value.includes('T') ? value : `${value.slice(0, 10)}T00:00:00`)
  return Number.isNaN(parsed.getTime())
    ? value
    : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(parsed)
}

function money(value: BillingAmount, currency: string): string {
  return `${currency} ${String(value)}`
}

function errorText(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.statusCode === 401) return 'Your session has expired. Sign in again to continue.'
    if (error.statusCode === 403) return 'Your account is not authorized to view or change this billing information.'
    if (error.statusCode === 404) return 'The requested billing record was not found.'
    if (error.statusCode === 409) return error.message
    if (error.statusCode === 422) return error.message
    if (error.statusCode === null) return 'Could not reach the Gatherly API. Check your connection and retry.'
    return error.message
  }
  return error instanceof Error ? error.message : 'The billing request could not be completed.'
}

function statusTone(value: string): 'brand' | 'neutral' | 'warning' | 'danger' {
  if (value === 'active' || value === 'successful' || value === 'covered') return 'brand'
  if (value === 'trial' || value === 'pending' || value === 'past_due') return 'warning'
  if (value === 'expired' || value === 'cancelled' || value === 'failed') return 'danger'
  return 'neutral'
}

function titleCase(value: string): string {
  return value.replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase())
}

function planPrice(plan: BillingPlan, frequency: BillingFrequency, currency: string): string {
  return money(frequency === 'annual' ? plan.annual_price : plan.monthly_price, currency)
}

function currentPeriodPrice(status: SubscriptionStatus): string | null {
  const plan = status.plan_details
  if (!plan) return null
  return planPrice(plan, status.billing_frequency, status.currency)
}

function hasContradictoryMemberFeature(plan: BillingPlan): boolean {
  return plan.member_limit !== null && plan.features.some((feature) => /unlimited members/i.test(feature))
}

function SubscriptionCard({ status }: { status: SubscriptionStatus }) {
  const covered = status.network_coverage?.is_covered_by_parent ?? false
  return (
    <section aria-label="Current subscription" className="card card--padded billing-current">
      <div className="billing-section-heading">
        <div>
          <h2>Current subscription</h2>
          <p>Subscription state and dates are reported by Gatherly.</p>
        </div>
        <Badge tone={statusTone(status.status)}>{titleCase(status.status)}</Badge>
      </div>
      {covered ? (
        <div className="billing-covered-notice" role="status">
          This organization is covered by its parent network subscription. No independent payment is required while coverage is active.
        </div>
      ) : null}
      {status.is_final_warning ? (
        <div className="billing-warning" role="status">
          The backend reports that this trial is within its final three days.
        </div>
      ) : null}
      {status.is_expired ? (
        <div className="billing-warning" role="status">
          The backend reports this subscription as expired. Some organization operations may be restricted; server-side entitlement checks remain authoritative.
        </div>
      ) : null}
      <dl className="billing-detail-grid">
        <div><dt>Plan</dt><dd>{status.plan_name} ({status.plan_key})</dd></div>
        <div><dt>Billing period</dt><dd>{titleCase(status.billing_frequency)}</dd></div>
        <div><dt>Plan price</dt><dd>{currentPeriodPrice(status) ?? 'Not provided by the API'}</dd></div>
        <div><dt>Trial ends</dt><dd>{formatDate(status.trial?.ends_at ?? status.trial_ends_at)}</dd></div>
        <div><dt>Current period</dt><dd>{formatDate(status.current_period?.starts_at)}</dd></div>
        <div><dt>Renewal / access end</dt><dd>{formatDate(status.current_period?.ends_at ?? status.current_period_end)}</dd></div>
        <div><dt>Days remaining</dt><dd>{status.days_remaining}</dd></div>
        <div><dt>Gateway</dt><dd>{status.gateway}</dd></div>
        <div><dt>Cancellation</dt><dd>{status.cancel_at_period_end ? 'Scheduled at period end' : 'Not scheduled'}</dd></div>
        {status.network_coverage?.parent_summary ? (
          <div>
            <dt>Parent network</dt>
            <dd>{status.network_coverage.parent_summary.plan_key ?? 'Plan not returned'}</dd>
          </div>
        ) : null}
      </dl>
    </section>
  )
}

function EntitlementCard({
  error,
  isLoading,
  onRetry,
  entitlements,
}: {
  error: unknown
  isLoading: boolean
  onRetry: () => void
  entitlements: ReturnType<typeof useBillingEntitlements>['data']
}) {
  return (
    <section aria-label="Plan entitlements" className="card card--padded billing-entitlements">
      <div className="billing-section-heading">
        <div>
          <h2>Entitlements and usage</h2>
          <p>Limits and usage are returned by the backend; the frontend does not recalculate them.</p>
        </div>
      </div>
      {error ? (
        <ErrorState
          title="Unable to load entitlements"
          message={errorText(error)}
          action={<Button onClick={onRetry} type="button" variant="secondary">Retry entitlements</Button>}
        />
      ) : isLoading ? (
        <LoadingIndicator label="Loading plan entitlements" />
      ) : entitlements ? (
        <>
          <dl className="billing-detail-grid">
            <div>
              <dt>Members</dt>
              <dd>{entitlements.members.current} / {entitlements.members.limit ?? 'Unlimited'}</dd>
            </div>
            <div>
              <dt>Additional branches</dt>
              <dd>{entitlements.additional_branches.current} / {entitlements.additional_branches.limit ?? 'Not limited by API'}</dd>
            </div>
            <div>
              <dt>Automated emails this month</dt>
              <dd>
                {entitlements.email_automated_current} / {entitlements.email_automated_limit ?? 'Unlimited'}
              </dd>
            </div>
            <div>
              <dt>Bulk email</dt>
              <dd>{entitlements.bulk_email_enabled ? 'Available' : 'Not included'}</dd>
            </div>
          </dl>
          {entitlements.upgrade_recommendation ? (
            <div className="billing-upgrade-recommendation">
              <strong>Upgrade guidance</strong>
              <p>{entitlements.upgrade_recommendation.message}</p>
              {entitlements.upgrade_recommendation.target_plans.length ? (
                <p>Suggested plans: {entitlements.upgrade_recommendation.target_plans.join(', ')}</p>
              ) : null}
            </div>
          ) : null}
          <ul className="billing-feature-list">
            {entitlements.features.map((feature) => <li key={feature}>{feature}</li>)}
          </ul>
          {entitlements.requires_enterprise_contact ? (
            <p className="gatherly-muted">The backend recommends contacting enterprise support for a custom entitlement.</p>
          ) : null}
        </>
      ) : (
        <p className="gatherly-muted">Entitlement data is unavailable.</p>
      )}
    </section>
  )
}

function PlanCard({
  plan,
  catalogCurrency,
  selectedFrequency,
  isCurrent,
  canManage,
  checkoutDisabled,
  blockedMessage,
  onCheckout,
}: {
  plan: BillingPlan
  catalogCurrency: string
  selectedFrequency: BillingFrequency
  isCurrent: boolean
  canManage: boolean
  checkoutDisabled: boolean
  blockedMessage?: string | null
  onCheckout: (plan: BillingPlan) => void
}) {
  const available = plan.is_active && plan.is_available_for_checkout
  return (
    <article className={`billing-plan-card${isCurrent ? ' billing-plan-card--current' : ''}`}>
      <div className="billing-section-heading">
        <div>
          <h3>{plan.name}</h3>
          <p>{plan.description || 'No plan description returned.'}</p>
        </div>
        {isCurrent ? <Badge>Current plan</Badge> : null}
        {!available ? <Badge tone="neutral">Unavailable</Badge> : null}
      </div>
      <p className="billing-plan-price">
        <strong>{planPrice(plan, selectedFrequency, catalogCurrency)}</strong>
        <span> / {selectedFrequency === 'annual' ? 'year' : 'month'}</span>
      </p>
      {selectedFrequency === 'annual' ? (
        <p className="gatherly-muted">
          Annual discount: {String(plan.annual_discount_percentage)}% as returned by the API.
        </p>
      ) : null}
      <dl className="billing-plan-limits">
        <div><dt>Members</dt><dd>{plan.member_limit ?? 'Unlimited'}</dd></div>
        <div><dt>Additional branches</dt><dd>{plan.additional_branch_limit ?? 'Unlimited'}</dd></div>
        <div><dt>Category</dt><dd>{titleCase(plan.category)}</dd></div>
      </dl>
      {hasContradictoryMemberFeature(plan) ? (
        <p className="billing-warning">
          The API's member limit conflicts with this plan's feature text. Confirm the applicable limit before checkout.
        </p>
      ) : null}
      {plan.features.length ? (
        <ul className="billing-feature-list">
          {plan.features.map((feature) => <li key={feature}>{feature}</li>)}
        </ul>
      ) : <p className="gatherly-muted">No plan features were returned.</p>}
      {canManage ? (
        <Button
          disabled={!available || checkoutDisabled || isCurrent || Boolean(blockedMessage)}
          onClick={() => onCheckout(plan)}
          type="button"
          variant={isCurrent ? 'secondary' : 'primary'}
        >
          {isCurrent
            ? 'Current plan'
            : !available
              ? 'Not available for checkout'
              : blockedMessage
                ? blockedMessage
                : checkoutDisabled
                  ? 'Resolve pending payment first'
                : `Continue with ${plan.name}`}
        </Button>
      ) : <p className="gatherly-muted">Only authorized billing administrators can start checkout.</p>}
    </article>
  )
}

function PaymentHistory({
  error,
  isLoading,
  onRetry,
  onVerify,
  payments,
  verifying,
}: {
  error: unknown
  isLoading: boolean
  onRetry: () => void
  onVerify: (reference: string) => void
  payments: ReturnType<typeof useBillingHistory>['data']
  verifying: boolean
}) {
  if (error) {
    return (
      <ErrorState
        title="Unable to load payment history"
        message={errorText(error)}
        action={<Button onClick={onRetry} type="button" variant="secondary">Retry payment history</Button>}
      />
    )
  }
  if (isLoading) return <LoadingIndicator label="Loading payment history" />
  if (!payments?.length) {
    return <EmptyState title="No billing history" description="The billing history endpoint returned no payment records." />
  }
  return (
    <div className="table-scroll billing-table-wrap">
      <table className="table billing-table">
        <thead>
          <tr>
            <th scope="col">Date</th>
            <th scope="col">Plan</th>
            <th scope="col">Period</th>
            <th scope="col">Reference</th>
            <th scope="col">Status</th>
            <th scope="col">Amount</th>
            <th scope="col"><span className="sr-only">Payment actions</span></th>
          </tr>
        </thead>
        <tbody>
          {payments.map((payment) => (
            <tr key={payment.payment_id}>
              <td>{formatDate(payment.created_at)}</td>
              <td>{payment.plan_name}</td>
              <td>{titleCase(payment.billing_frequency)}</td>
              <td>{payment.transaction_ref}</td>
              <td><Badge tone={statusTone(payment.status)}>{titleCase(payment.status)}</Badge></td>
              <td>{money(payment.amount, payment.currency)}</td>
              <td>
                {payment.status === 'pending' ? (
                  <Button
                    disabled={verifying}
                    onClick={() => onVerify(payment.transaction_ref)}
                    size="small"
                    type="button"
                    variant="secondary"
                  >
                    Verify status
                  </Button>
                ) : '—'}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="gatherly-muted">Showing up to 100 records returned by the billing history endpoint.</p>
    </div>
  )
}

function NetworkBillingSection({
  error,
  isLoading,
  onRetry,
  summary,
  onPreview,
  onSetBranchBillingMode,
  onDetachBranch,
  detachPending,
  onInviteBranchAdmin,
  invitePending,
  preview,
  previewPending,
  onConfirm,
  confirmPending,
  transitionError,
}: {
  error: unknown
  isLoading: boolean
  onRetry: () => void
  summary: ReturnType<typeof useNetworkBilling>['data']
  onPreview: (mode: NetworkBillingMode) => void
  onSetBranchBillingMode: (branchTenantId: string, mode: 'parent' | 'independent') => void
  onDetachBranch: (branchTenantId: string, planKey: 'starter' | 'growth', notes: string) => Promise<boolean>
  detachPending: boolean
  onInviteBranchAdmin: (branchTenantId: string, email: string) => Promise<BranchAdministratorInvitation>
  invitePending: boolean
  preview: NetworkTransitionPreview | null
  previewPending: boolean
  onConfirm: (notes: string) => Promise<boolean>
  confirmPending: boolean
  transitionError: string
}) {
  const [selectedTargetMode, setSelectedTargetMode] = useState<NetworkBillingMode | null>(null)
  const targetMode = selectedTargetMode ??
    (summary?.billing_mode === 'centralized' ? 'independent' : 'centralized')
  const [confirmationOpen, setConfirmationOpen] = useState(false)
  const [acknowledged, setAcknowledged] = useState(false)
  const [notes, setNotes] = useState('')
  const [selectedDetachBranch, setSelectedDetachBranch] = useState<NetworkBillingBranch | null>(null)
  const [selectedDetachPlan, setSelectedDetachPlan] = useState<'starter' | 'growth'>('starter')
  const [detachAcknowledged, setDetachAcknowledged] = useState(false)
  const [detachNotes, setDetachNotes] = useState('')
  const [administratorEmail, setAdministratorEmail] = useState('')
  const [invitationFeedback, setInvitationFeedback] = useState('')

  async function inviteAdministrator() {
    if (!selectedDetachBranch || !administratorEmail.trim() || invitePending) return
    try {
      const result = await onInviteBranchAdmin(selectedDetachBranch.tenant_id, administratorEmail)
      setInvitationFeedback(result.email_sent
        ? `Invitation sent to ${result.email}. It expires ${formatDate(result.expires_at)}. The administrator must accept it before conversion.`
        : `Invitation created for ${result.email}, but email delivery did not complete. Use this local invitation link: ${result.invitation_link ?? 'Check the API response in the local server log'}`)
    } catch {
      setInvitationFeedback('The invitation could not be created. Review the error shown above and try again.')
    }
  }

  async function confirmDetach() {
    if (!selectedDetachBranch || !detachAcknowledged || detachPending) return
    if (await onDetachBranch(selectedDetachBranch.tenant_id, selectedDetachPlan, detachNotes)) {
      setSelectedDetachBranch(null)
      setDetachAcknowledged(false)
      setDetachNotes('')
    }
  }

  async function confirm() {
    if (!acknowledged || confirmPending) return
    if (await onConfirm(notes)) {
      setConfirmationOpen(false)
      setAcknowledged(false)
      setNotes('')
      setSelectedTargetMode(null)
    }
  }

  return (
    <section aria-label="Network billing" className="card card--padded billing-network">
      <div className="billing-section-heading">
        <div>
          <h2>Network billing</h2>
          <p>Network billing changes affect branch payment responsibility.</p>
        </div>
      </div>
      {error ? (
        <ErrorState
          title="Unable to load network billing"
          message={errorText(error)}
          action={<Button onClick={onRetry} type="button" variant="secondary">Retry network billing</Button>}
        />
      ) : isLoading ? (
        <LoadingIndicator label="Loading network billing" />
      ) : summary ? (
        <>
          <dl className="billing-detail-grid">
            <div><dt>Default billing mode</dt><dd>{titleCase(summary.billing_mode)}</dd></div>
            <div><dt>Covered branches</dt><dd>{summary.network_allowance.branches_covered} / {summary.network_allowance.branch_limit ?? 'Unlimited'}</dd></div>
            <div><dt>Total branches</dt><dd>{summary.network_allowance.total_network_branches}</dd></div>
            <div><dt>Remaining branch allowance</dt><dd>{summary.network_allowance.remaining_branch_allowance ?? 'Unlimited'}</dd></div>
            <div><dt>Network member limit</dt><dd>{summary.network_allowance.member_limit ?? 'Unlimited'}</dd></div>
          </dl>
          {summary.branches.length ? (
            <ul className="billing-network-list">
              {summary.branches.map((branch) => (
                <li key={branch.tenant_id}>
                  <div><strong>{branch.name}</strong><span>{branch.location || branch.tenant_id}</span></div>
                  <Badge tone={statusTone(branch.branch_subscription.status)}>
                    {titleCase(branch.branch_subscription.status)}
                  </Badge>
                  <div className="billing-branch-payer">
                    <span>Who pays?</span>
                    <Select
                      id={'branch-billing-' + branch.tenant_id}
                      label={'Billing payer for ' + branch.name}
                      value={branch.billing_mode}
                      onChange={(event) => onSetBranchBillingMode(
                        branch.tenant_id,
                        event.target.value as 'parent' | 'independent',
                      )}
                    >
                      <option value="parent">Parent organization</option>
                      <option value="independent">Branch independently</option>
                    </Select>
                  </div>
                  <span>{formatDate(branch.branch_subscription.renewal_date)}</span>
                  {summary.parent_subscription.plan_key === 'network' &&
                    ['active', 'trial'].includes(branch.tenant_status) ? (
                      <Button
                        onClick={() => {
                          setSelectedDetachBranch(branch)
                          setSelectedDetachPlan(branch.branch_subscription.plan_key === 'growth' || branch.branch_subscription.plan_key === 'branch_growth' ? 'growth' : 'starter')
                          setDetachAcknowledged(false)
                          setDetachNotes('')
                          setAdministratorEmail('')
                          setInvitationFeedback('')
                        }}
                        type="button"
                        variant="danger"
                      >
                        Convert to standalone
                      </Button>
                    ) : null}
                </li>
              ))}
            </ul>
          ) : <p className="gatherly-muted">No network branches were returned.</p>}
          <div className="billing-network-transition">
            <Select
              id="billing-network-mode"
              label="Default for all branches"
              value={targetMode}
              onChange={(event) => {
                setSelectedTargetMode(event.target.value as NetworkBillingMode)
              }}
            >
              <option value="centralized">Centralized</option>
              <option value="independent">Independent</option>
            </Select>
            <Button
              disabled={previewPending || targetMode === summary.billing_mode}
              onClick={() => onPreview(targetMode)}
              type="button"
              variant="secondary"
            >
              {previewPending ? 'Preparing preview…' : 'Preview billing change'}
            </Button>
          </div>
          {preview ? (
            <div className="billing-transition-preview">
              <h3>Transition preview</h3>
              <p>{preview.message ?? preview.consequences.summary}</p>
              <dl className="billing-detail-grid">
                <div><dt>Parent responsibility</dt><dd>{preview.consequences.parent_responsibility}</dd></div>
                <div><dt>Branch responsibility</dt><dd>{preview.consequences.branch_responsibility}</dd></div>
                <div><dt>Double-billing protection</dt><dd>{preview.consequences.double_billing_protection}</dd></div>
                <div><dt>Effective date</dt><dd>{preview.consequences.effective_date}</dd></div>
                <div><dt>Affected branches</dt><dd>{preview.affected_branches_count}</dd></div>
              </dl>
              {preview.requires_confirmation ? (
                <Button
                  onClick={() => setConfirmationOpen(true)}
                  type="button"
                  variant="danger"
                >
                  Confirm network billing change
                </Button>
              ) : null}
            </div>
          ) : null}
          {transitionError ? <div className="gatherly-error" role="alert">{transitionError}</div> : null}
          <Modal
            onClose={() => {
              if (!confirmPending) setConfirmationOpen(false)
            }}
            open={confirmationOpen}
            title="Confirm network billing change?"
          >
            <p className="billing-warning">
              This change affects billing responsibility for {preview?.affected_branches_count ?? 0} branches.
              Review the preview before confirming.
            </p>
            <Input
              id="billing-network-notes"
              label="Notes (optional)"
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
            />
            <label className="billing-acknowledgement">
              <input
                checked={acknowledged}
                onChange={(event) => setAcknowledged(event.target.checked)}
                type="checkbox"
              />
              <span>I understand and approve this network billing change.</span>
            </label>
            <div className="gatherly-form__actions">
              <Button
                disabled={confirmPending}
                onClick={() => setConfirmationOpen(false)}
                type="button"
                variant="secondary"
              >
                Cancel
              </Button>
              <Button
                disabled={!acknowledged || confirmPending}
                onClick={() => void confirm()}
                type="button"
                variant="danger"
              >
                {confirmPending ? 'Updating…' : 'Confirm change'}
              </Button>
            </div>
          </Modal>
          <Modal
            onClose={() => {
              if (!detachPending) {
                setSelectedDetachBranch(null)
                setDetachAcknowledged(false)
                setDetachNotes('')
              }
            }}
            open={selectedDetachBranch !== null}
            title="Convert branch into a standalone organization?"
          >
            {selectedDetachBranch ? (
              <>
                <p>
                  <strong>{selectedDetachBranch.name}</strong> will become an independent Gatherly organization.
                  Its existing tenant identity and tenant-scoped records will remain unchanged.
                </p>
                <ul>
                  <li>Members, administrators, events, attendance, finance records, invitations and other tenant data remain in place.</li>
                  <li>Its parent relationship will end; historical billing and parent references will remain auditable.</li>
                  <li>Choose the standalone subscription the new organization will own:</li>
                  <li>
                    If it has no usable independent subscription, its subscription will require checkout after conversion.
                    Existing paid-through dates and gateway references are retained where present.
                  </li>
                </ul>
                <Select
                  id="billing-branch-standalone-plan"
                  label="New organization's subscription"
                  value={selectedDetachPlan}
                  onChange={(event) => setSelectedDetachPlan(event.target.value as 'starter' | 'growth')}
                >
                  <option value="starter">Starter — NGN 1,500/month (no branches)</option>
                  <option value="growth">Growth — NGN 3,000/month (no branches)</option>
                </Select>
                <p className="gatherly-muted">
                  The branch must have an active administrator in its own organization. If it does not, invite one below. The invitation is created inside the branch tenant, not the parent network.
                </p>
                <label className="form-control">
                  <span>New administrator's email</span>
                  <input
                    autoComplete="email"
                    className="form-control__input"
                    onChange={(event) => setAdministratorEmail(event.target.value)}
                    type="email"
                    value={administratorEmail}
                  />
                </label>
                <Button
                  disabled={!administratorEmail.trim() || invitePending}
                  onClick={() => void inviteAdministrator()}
                  type="button"
                  variant="secondary"
                >
                  {invitePending ? 'Creating invitation…' : 'Invite branch administrator'}
                </Button>
                {invitationFeedback ? <p className="gatherly-notice" role="status">{invitationFeedback}</p> : null}
                <Input
                  id="billing-branch-detach-notes"
                  label="Conversion notes (optional)"
                  value={detachNotes}
                  onChange={(event) => setDetachNotes(event.target.value)}
                />
                <label className="billing-acknowledgement">
                  <input
                    checked={detachAcknowledged}
                    onChange={(event) => setDetachAcknowledged(event.target.checked)}
                    type="checkbox"
                  />
                  <span>I authorize this conversion and understand that the branch will no longer belong to the parent network.</span>
                </label>
                {transitionError ? <div className="gatherly-error" role="alert">{transitionError}</div> : null}
                <div className="gatherly-form__actions">
                  <Button
                    disabled={detachPending}
                    onClick={() => setSelectedDetachBranch(null)}
                    type="button"
                    variant="secondary"
                  >
                    Cancel
                  </Button>
                  <Button
                    disabled={!detachAcknowledged || detachPending}
                    onClick={() => void confirmDetach()}
                    type="button"
                    variant="danger"
                  >
                    {detachPending ? 'Converting…' : 'Confirm standalone conversion'}
                  </Button>
                </div>
              </>
            ) : null}
          </Modal>
        </>
      ) : <p className="gatherly-muted">Network billing data is unavailable.</p>}
    </section>
  )
}

export function BillingPage() {
  const queryClient = useQueryClient()
  const { user } = useTenantAuth()
  const [searchParams] = useSearchParams()
  const role = typeof user?.role === 'string' ? user.role : ''
  const canView = billingViewRoles.includes(role)
  const canManage = billingManageRoles.includes(role)
  const canManageNetwork = networkManageRoles.includes(role)
  const plansQuery = useBillingPlans(canView)
  const statusQuery = useBillingStatus(canView)
  const entitlementsQuery = useBillingEntitlements(canView)
  const historyQuery = useBillingHistory(canView)
  const networkQuery = useNetworkBilling(canManageNetwork)
  const [frequency, setFrequency] = useState<BillingFrequency>('monthly')
  const [checkout, setCheckout] = useState<Awaited<ReturnType<typeof initializeCheckout>> | null>(null)
  const [checkoutError, setCheckoutError] = useState('')
  const [cancellationOpen, setCancellationOpen] = useState(false)
  const [cancellationReason, setCancellationReason] = useState('')
  const [notice, setNotice] = useState('')
  const [networkPreview, setNetworkPreview] = useState<NetworkTransitionPreview | null>(null)
  const [networkTransitionError, setNetworkTransitionError] = useState('')
  const checkoutLock = useRef(false)
  const handledCallbackReference = useRef('')
  const callbackReference = searchParams.get('reference') || searchParams.get('session_id') || ''
  const callbackStatus = searchParams.get('status') || ''

  const checkoutMutation = useMutation({ mutationFn: initializeCheckout })
  const verificationMutation = useMutation({
    mutationFn: verifyPayment,
    onSuccess: async (payment) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: billingStatusQueryKey }),
        queryClient.invalidateQueries({ queryKey: billingEntitlementsQueryKey }),
        queryClient.invalidateQueries({ queryKey: billingHistoryQueryKey }),
      ])
      if (payment.status !== 'pending') {
        checkoutLock.current = false
        setCheckout(null)
      }
    },
  })
  const cancellationMutation = useMutation({
    mutationFn: cancelSubscription,
    onSuccess: async (result) => {
      setNotice(result.message)
      setCancellationOpen(false)
      setCancellationReason('')
      await queryClient.invalidateQueries({ queryKey: billingQueryKey })
    },
  })
  const networkPreviewMutation = useMutation({
    mutationFn: previewNetworkBillingTransition,
    onSuccess: (preview) => {
      setNetworkPreview(preview)
      setNetworkTransitionError('')
    },
  })
  const branchDetachmentMutation = useMutation({
    mutationFn: ({ branchTenantId, planKey, notes }: { branchTenantId: string; planKey: 'starter' | 'growth'; notes: string }) =>
      detachNetworkBranch(branchTenantId, planKey, notes),
    onSuccess: async (result) => {
      setNotice(`${result.message} Organization administrator: ${result.administrator_name}.`)
      setNetworkTransitionError('')
      setNetworkPreview(null)
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: networkBillingQueryKey }),
        queryClient.invalidateQueries({ queryKey: billingStatusQueryKey }),
        queryClient.invalidateQueries({ queryKey: billingEntitlementsQueryKey }),
        queryClient.invalidateQueries({ queryKey: billingHistoryQueryKey }),
      ])
    },
    onError: (error) => setNetworkTransitionError(errorText(error)),
  })
  const branchAdministratorInviteMutation = useMutation({
    mutationFn: ({ branchTenantId, email }: { branchTenantId: string; email: string }) =>
      inviteNetworkBranchAdministrator(branchTenantId, email),
    onSuccess: async () => {
      setNetworkTransitionError('')
      await queryClient.invalidateQueries({ queryKey: networkBillingQueryKey })
    },
    onError: (error) => setNetworkTransitionError(errorText(error)),
  })
  const branchBillingMutation = useMutation({
    mutationFn: ({ branchTenantId, mode }: { branchTenantId: string; mode: 'parent' | 'independent' }) =>
      setNetworkBranchBillingMode(branchTenantId, mode),
    onSuccess: async (result) => {
      setNotice(result.message)
      setNetworkTransitionError('')
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: networkBillingQueryKey }),
        queryClient.invalidateQueries({ queryKey: billingStatusQueryKey }),
        queryClient.invalidateQueries({ queryKey: billingEntitlementsQueryKey }),
      ])
    },
    onError: (error) => setNetworkTransitionError(errorText(error)),
  })
  const networkConfirmMutation = useMutation({
    mutationFn: ({ mode, notes }: { mode: NetworkBillingMode; notes: string }) =>
      confirmNetworkBillingTransition(mode, notes),
    onSuccess: async (result) => {
      setNetworkPreview(null)
      setNetworkTransitionError('')
      setNotice(result.message)
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: networkBillingQueryKey }),
        queryClient.invalidateQueries({ queryKey: billingStatusQueryKey }),
        queryClient.invalidateQueries({ queryKey: billingEntitlementsQueryKey }),
      ])
    },
    onError: (error) => setNetworkTransitionError(errorText(error)),
  })
  const mutateVerifyPayment = verificationMutation.mutate

  useEffect(() => {
    if (!callbackReference || handledCallbackReference.current === callbackReference) return
    handledCallbackReference.current = callbackReference
    mutateVerifyPayment(callbackReference)
  }, [callbackReference, mutateVerifyPayment])

  async function beginCheckout(plan: BillingPlan) {
    if (
      checkoutLock.current ||
      !canManage ||
      plan.is_active !== true ||
      plan.is_available_for_checkout !== true ||
      historyQuery.data?.some((payment) => payment.status === 'pending')
    ) return
    checkoutLock.current = true
    setCheckoutError('')
    setNotice('')
    try {
      const session = await checkoutMutation.mutateAsync({
        plan_key: plan.plan_key,
        billing_frequency: frequency,
      })
      setCheckout(session)
      await queryClient.invalidateQueries({ queryKey: billingHistoryQueryKey })
    } catch (error) {
      checkoutLock.current = false
      setCheckoutError(errorText(error))
    }
  }

  function verify(reference: string) {
    setNotice('')
    verificationMutation.mutate(reference)
  }

  function requestCancellation() {
    if (cancellationMutation.isPending) return
    setNotice('')
    cancellationMutation.mutate(cancellationReason)
  }

  if (!canView) {
    return (
      <div className="billing-page">
        <PageHeader title="Billing" description="Manage your organization's Gatherly subscription." />
        <ErrorState
          title="Billing access restricted"
          message="Your current organization role is not authorized to view billing information."
        />
      </div>
    )
  }

  const currentPendingPayment = historyQuery.data?.find((payment) => payment.status === 'pending')
  const checkoutDisabled = !canManage ||
    checkoutMutation.isPending ||
    verificationMutation.isPending ||
    Boolean(currentPendingPayment) ||
    Boolean(checkout)
  const plans = plansQuery.data?.plans ?? []
  const isBranchTenant = Boolean(statusQuery.data?.network_coverage?.parent_tenant_id)
  const isCoveredByParent = statusQuery.data?.network_coverage?.is_covered_by_parent ?? false
  const isEnterpriseParent = !isBranchTenant && statusQuery.data?.plan_key === 'network'
  const enterpriseBranchCount = networkQuery.data?.branches.length ?? 0
  const enterpriseDowngradeBlockMessage = !isEnterpriseParent
    ? null
    : !canManageNetwork
      ? 'Network administrator verification required'
      : networkQuery.isLoading || networkQuery.isFetching
        ? 'Checking branch status'
        : networkQuery.error
          ? 'Unable to verify branch status'
          : enterpriseBranchCount > 0
            ? 'Resolve branches before downgrade'
            : null
  const eligiblePlans = isCoveredByParent
    ? []
    : plans.filter((plan) => isBranchTenant ? plan.category === 'branch' : plan.category !== 'branch')
  const verifiedPayment = verificationMutation.data

  return (
    <div className="billing-page">
      <PageHeader
        title="Billing"
        description="Review subscription status, plan entitlements, and payment history."
        action={(
          <Button
            disabled={statusQuery.isFetching || plansQuery.isFetching || historyQuery.isFetching}
            onClick={() => void queryClient.invalidateQueries({ queryKey: billingQueryKey })}
            type="button"
            variant="secondary"
          >
            <RefreshCw aria-hidden="true" size={16} />
            Refresh billing
          </Button>
        )}
      />
      {notice ? <div className="gatherly-notice" role="status">{notice}</div> : null}
      {callbackStatus && callbackReference ? (
        <div className="billing-callback-notice" role="status">
          Payment return received. Checking the authoritative status with Gatherly; the browser return itself does not confirm payment.
        </div>
      ) : null}
      {callbackStatus && !callbackReference ? (
        <div className="gatherly-error" role="alert">
          Payment return received without a transaction reference. No payment status has been assumed.
        </div>
      ) : null}
      {verificationMutation.error ? (
        <ErrorState
          title="Unable to verify payment"
          message={errorText(verificationMutation.error)}
          action={callbackReference
            ? <Button onClick={() => verify(callbackReference)} type="button" variant="secondary">Retry verification</Button>
            : undefined}
        />
      ) : null}
      {verifiedPayment ? (
        <div className={`billing-payment-result billing-payment-result--${verifiedPayment.status}`} role="status">
          <Badge tone={statusTone(verifiedPayment.status)}>{titleCase(verifiedPayment.status)}</Badge>
          <span>
            {verifiedPayment.status === 'successful'
              ? 'Gatherly confirmed this payment. Subscription and entitlement data are being refreshed.'
              : verifiedPayment.status === 'pending'
                ? 'Payment remains pending. Your subscription has not been marked active by this page.'
                : `The backend returned a ${verifiedPayment.status} payment state.`}
          </span>
        </div>
      ) : null}

      {plansQuery.data?.gateway_environment === 'sandbox' ? (
        <div className="billing-sandbox-notice" role="status">
          <ShieldCheck aria-hidden="true" size={18} />
          <span>
            The billing API reports the Bachs sandbox environment. Checkout remains pending until Gatherly verifies it; this interface will not simulate payment success.
          </span>
        </div>
      ) : null}

      {statusQuery.error ? (
        <section className="card card--padded">
          <ErrorState
            title={statusQuery.error instanceof ApiError && statusQuery.error.statusCode === 403
              ? 'Subscription access restricted'
              : 'Unable to load subscription status'}
            message={errorText(statusQuery.error)}
            action={<Button onClick={() => void statusQuery.refetch()} type="button" variant="secondary">Retry subscription</Button>}
          />
        </section>
      ) : statusQuery.isLoading ? (
        <section className="card card--padded"><LoadingIndicator label="Loading subscription status" /></section>
      ) : statusQuery.data ? (
        <SubscriptionCard status={statusQuery.data} />
      ) : null}

      <EntitlementCard
        entitlements={entitlementsQuery.data}
        error={entitlementsQuery.error}
        isLoading={entitlementsQuery.isLoading}
        onRetry={() => void entitlementsQuery.refetch()}
      />

      <section aria-label="Subscription plans" className="billing-plans-section">
        <div className="billing-section-heading">
          <div>
            <h2>Available plans</h2>
            <p>{isCoveredByParent ? "Your parent organization currently covers this branch. A separate subscription is not required." : isBranchTenant ? "Choose an independent subscription for this branch. Branches cannot create nested branches." : "Choose a plan for the parent church. Only Enterprise includes unlimited branch creation; each branch keeps its configured parent-funded or independent billing arrangement."}</p>
          </div>
          <Select
            id="billing-frequency"
            label="Billing period"
            value={frequency}
            onChange={(event) => setFrequency(event.target.value as BillingFrequency)}
          >
            <option value="monthly">Monthly</option>
            <option value="annual">Annual</option>
          </Select>
        </div>
        {isEnterpriseParent && enterpriseDowngradeBlockMessage ? (
          <div className="card card--padded" role="status">
            <strong>Downgrade protection</strong>
            <p>
              {enterpriseDowngradeBlockMessage === 'Resolve branches before downgrade'
                ? `This Enterprise account has ${enterpriseBranchCount} attached branch(es). A downgrade is blocked until every branch is safely detached or transferred. Changing the billing payer alone does not detach a branch. Existing branch records, members, events, and finance history will be preserved; nothing will be deleted.`
                : enterpriseDowngradeBlockMessage === 'Checking branch status'
                  ? 'Checking existing branch relationships before allowing a downgrade.'
                  : enterpriseDowngradeBlockMessage === 'Unable to verify branch status'
                    ? 'Branch status could not be verified. Downgrading is disabled until the network branch list can be checked.'
                    : 'A network administrator must verify the branch list before this Enterprise subscription can be downgraded.'}
            </p>
          </div>
        ) : null}
        {plansQuery.error ? (
          <ErrorState
            title="Unable to load plans"
            message={errorText(plansQuery.error)}
            action={<Button onClick={() => void plansQuery.refetch()} type="button" variant="secondary">Retry plans</Button>}
          />
        ) : plansQuery.isLoading ? (
          <LoadingIndicator label="Loading subscription plans" />
        ) : eligiblePlans.length ? (
          <div className="billing-plan-grid">
            {eligiblePlans.map((plan) => (
              <PlanCard
                canManage={canManage}
                catalogCurrency={plansQuery.data?.currency ?? 'NGN'}
                checkoutDisabled={checkoutDisabled || historyQuery.isLoading || Boolean(historyQuery.error)}
                blockedMessage={isEnterpriseParent && plan.plan_key !== 'network' ? enterpriseDowngradeBlockMessage : null}
                isCurrent={statusQuery.data?.plan_key === plan.plan_key &&
                  statusQuery.data.status === 'active' &&
                  statusQuery.data.billing_frequency === frequency}
                key={plan.plan_key}
                onCheckout={(selected) => void beginCheckout(selected)}
                plan={plan}
                selectedFrequency={frequency}
              />
            ))}
          </div>
        ) : (
          <EmptyState title="No subscription plans" description={isCoveredByParent ? "Your parent organization covers this branch. A separate checkout is not required." : isBranchTenant ? "No independent branch plans are currently available." : "The billing API returned no parent organization plans."} />
        )}
        {plansQuery.data ? (
          <p className="gatherly-muted">
            Trial duration: {plansQuery.data.trial_duration_days} days. Annual discount: {String(plansQuery.data.annual_discount_percentage)}%.
          </p>
        ) : null}
        {historyQuery.error ? (
          <div className="billing-warning" role="alert">
            Payment history could not be loaded. Checkout is disabled until existing pending payments can be checked.
            <Button onClick={() => void historyQuery.refetch()} type="button" variant="secondary">Retry history</Button>
          </div>
        ) : null}
        {currentPendingPayment ? (
          <div className="billing-warning" role="status">
            A payment for {currentPendingPayment.plan_name} is pending. Verify its status before starting another checkout.
          </div>
        ) : null}
        {checkoutError ? <div className="gatherly-error" role="alert">{checkoutError}</div> : null}
        {checkoutMutation.isPending ? <LoadingIndicator label="Initializing secure checkout" /> : null}
        {checkout ? (
          <div className="billing-checkout-result" role="status">
            <Badge tone={statusTone(checkout.status)}>{titleCase(checkout.status)}</Badge>
            <p>
              Checkout initialized by Gatherly for {checkout.plan_name}:
              {' '}{money(checkout.amount, checkout.currency)} per {titleCase(checkout.billing_frequency)}.
            </p>
            <p>Payment reference: {checkout.transaction_ref}</p>
            <a className="button button--primary" href={checkout.checkout_url}>
              Continue to Bachs checkout <ArrowUpRight aria-hidden="true" size={16} />
            </a>
          </div>
        ) : null}
      </section>

      {canManage && statusQuery.data && statusQuery.data.is_active && !statusQuery.data.cancel_at_period_end ? (
        <section className="card card--padded billing-cancellation">
          <div className="billing-section-heading">
            <div>
              <h2>Subscription cancellation</h2>
              <p>Cancellation takes effect at the end of the current billing period or trial. It is not immediate.</p>
            </div>
            <Button onClick={() => setCancellationOpen(true)} type="button" variant="danger">
              Request cancellation
            </Button>
          </div>
        </section>
      ) : statusQuery.data?.cancel_at_period_end ? (
        <div className="billing-warning" role="status">
          Cancellation is already scheduled. Access is retained until {formatDate(statusQuery.data.current_period_end ?? statusQuery.data.trial_ends_at)}.
        </div>
      ) : null}

      <section aria-label="Billing history" className="card card--padded billing-history">
        <div className="billing-section-heading">
          <div>
            <h2>Payment history</h2>
            <p>Payment states and amounts are returned by the tenant billing API.</p>
          </div>
        </div>
        <PaymentHistory
          error={historyQuery.error}
          isLoading={historyQuery.isLoading}
          onRetry={() => void historyQuery.refetch()}
          onVerify={verify}
          payments={historyQuery.data}
          verifying={verificationMutation.isPending}
        />
      </section>

      {canManageNetwork ? (
        <NetworkBillingSection
          confirmPending={networkConfirmMutation.isPending}
          error={networkQuery.error}
          isLoading={networkQuery.isLoading}
          onConfirm={async (notes) => {
            if (!networkPreview) return false
            try {
              await networkConfirmMutation.mutateAsync({
                mode: networkPreview.target_mode,
                notes,
              })
              return true
            } catch (error) {
              setNetworkTransitionError(errorText(error))
              return false
            }
          }}
          onPreview={(mode) => {
            setNetworkPreview(null)
            setNetworkTransitionError('')
            networkPreviewMutation.mutate(mode)
          }}
          onSetBranchBillingMode={(branchTenantId, mode) => branchBillingMutation.mutate({ branchTenantId, mode })}
          onDetachBranch={async (branchTenantId, planKey, notes) => {
            try {
              await branchDetachmentMutation.mutateAsync({ branchTenantId, planKey, notes })
              return true
            } catch (error) {
              setNetworkTransitionError(errorText(error))
              return false
            }
          }}
          detachPending={branchDetachmentMutation.isPending}
          onInviteBranchAdmin={async (branchTenantId, email) => {
            const result = await branchAdministratorInviteMutation.mutateAsync({ branchTenantId, email })
            setNotice(result.message)
            return result
          }}
          invitePending={branchAdministratorInviteMutation.isPending}
          onRetry={() => void networkQuery.refetch()}
          preview={networkPreview}
          previewPending={networkPreviewMutation.isPending}
          summary={networkQuery.data}
          transitionError={networkTransitionError || (networkPreviewMutation.error
            ? errorText(networkPreviewMutation.error)
            : '')}
        />
      ) : null}

      <Modal
        onClose={() => {
          if (!cancellationMutation.isPending) setCancellationOpen(false)
        }}
        open={cancellationOpen}
        title="Schedule subscription cancellation?"
      >
        <p className="billing-warning">
          Your subscription will remain in its current state until the current period or trial ends.
          The backend does not provide an undo operation for this request.
        </p>
        <label className="form-control" htmlFor="billing-cancellation-reason">
          <span>Reason (optional)</span>
          <textarea
            className="form-control__input"
            id="billing-cancellation-reason"
            maxLength={255}
            onChange={(event) => setCancellationReason(event.target.value)}
            rows={3}
            value={cancellationReason}
          />
        </label>
        {cancellationMutation.error ? (
          <div className="gatherly-error" role="alert">{errorText(cancellationMutation.error)}</div>
        ) : null}
        <div className="gatherly-form__actions">
          <Button
            disabled={cancellationMutation.isPending}
            onClick={() => setCancellationOpen(false)}
            type="button"
            variant="secondary"
          >
            Keep subscription
          </Button>
          <Button
            disabled={cancellationMutation.isPending}
            onClick={requestCancellation}
            type="button"
            variant="danger"
          >
            {cancellationMutation.isPending ? 'Requesting…' : 'Confirm cancellation'}
          </Button>
        </div>
      </Modal>
    </div>
  )
}
