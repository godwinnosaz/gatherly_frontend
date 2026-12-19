import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useEffect } from 'react'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { TenantAuthProvider, useTenantAuth } from '../../shared/auth/AuthProviders'
import { createTenantTestUser } from '../../test/tenant-user'
import { platformTokenStore, tenantTokenStore } from '../../shared/auth/token-store'
import {
  cancelSubscription,
  confirmNetworkBillingTransition,
  detachNetworkBranch,
  getBillingEntitlements,
  getBillingHistory,
  getBillingPlans,
  getBillingStatus,
  getNetworkBilling,
  initializeCheckout,
  previewNetworkBillingTransition,
  verifyPayment,
  type BillingEntitlements,
  type BillingPlan,
  type BillingPlanCatalog,
  type BranchDetachmentResult,
  type CancellationResult,
  type CheckoutSession,
  type NetworkBillingSummary,
  type NetworkTransitionPreview,
  type PaymentRecord,
  type SubscriptionStatus,
  type VerifiedPayment,
} from './billing-api'
import { BillingPage } from './BillingPage'

vi.mock('./billing-api', () => ({
  billingEntitlementsQueryKey: ['tenant-billing', 'entitlements'],
  billingHistoryQueryKey: ['tenant-billing', 'history'],
  billingPlansQueryKey: ['tenant-billing', 'plans'],
  billingQueryKey: ['tenant-billing'],
  billingStatusQueryKey: ['tenant-billing', 'status'],
  networkBillingQueryKey: ['tenant-billing', 'network'],
  cancelSubscription: vi.fn(),
  confirmNetworkBillingTransition: vi.fn(),
  detachNetworkBranch: vi.fn(),
  getBillingEntitlements: vi.fn(),
  getBillingHistory: vi.fn(),
  getBillingPlans: vi.fn(),
  getBillingStatus: vi.fn(),
  getNetworkBilling: vi.fn(),
  initializeCheckout: vi.fn(),
  previewNetworkBillingTransition: vi.fn(),
  verifyPayment: vi.fn(),
}))

const starter: BillingPlan = {
  plan_key: 'starter',
  name: 'Starter',
  category: 'individual',
  description: 'For a growing organization.',
  monthly_price: 1500,
  annual_price: 15840,
  annual_discount_percentage: 12,
  member_limit: null,
  additional_branch_limit: 0,
  branch_limit: 1,
  features: ['All Gatherly features included', 'Unlimited members'],
  email_automated_limit: null,
  bulk_email_enabled: true,
  is_available_for_checkout: true,
  is_active: true,
}

const growth: BillingPlan = {
  ...starter,
  plan_key: 'growth',
  name: 'Growth',
  monthly_price: 3000,
  annual_price: 31680,
  member_limit: null,
  additional_branch_limit: 0,
  branch_limit: 1,
  features: ['All Gatherly features included', 'Unlimited members', 'Single church workspace', 'No branch creation'],
  email_automated_limit: null,
  bulk_email_enabled: true,
}

const advanced: BillingPlan = {
  ...starter,
  plan_key: 'network',
  name: 'Enterprise',
  monthly_price: 5000,
  annual_price: 52800,
  member_limit: null,
  additional_branch_limit: null,
  branch_limit: null,
  features: ['All Gatherly features included', 'Create and manage unlimited branches', 'Each branch can be parent-funded or independently subscribed at NGN 1,500 or NGN 3,000'],
  email_automated_limit: null,
  bulk_email_enabled: true,
}

const branchStarter: BillingPlan = {
  ...starter,
  plan_key: 'branch_starter',
  name: 'Branch Starter',
  category: 'branch',
}

const branchGrowth: BillingPlan = {
  ...growth,
  plan_key: 'branch_growth',
  name: 'Branch Growth',
  category: 'branch',
}

const catalog: BillingPlanCatalog = {
  plans: [starter, growth, advanced, branchStarter, branchGrowth],
  currency: 'NGN',
  gateway: 'bachs',
  gateway_environment: 'sandbox',
  trial_duration_days: 30,
  annual_discount_percentage: 12,
}

const entitlementData: BillingEntitlements = {
  plan_key: 'growth',
  plan_name: 'Growth',
  category: 'individual',
  subscription_status: 'trial',
  additional_branches: {
    current: 0,
    limit: 1,
    remaining: 1,
    can_create: true,
    is_over_limit: false,
  },
  members: { current: 120, limit: null, remaining: null, can_add: true },
  email_automated_limit: null,
  email_automated_current: 23,
  bulk_email_enabled: true,
  features: ['Branch-level permissions'],
  upgrade_recommendation: null,
  requires_enterprise_contact: false,
}

const subscription: SubscriptionStatus = {
  subscription_id: 'sub-1',
  tenant_id: 'tenant-1',
  plan_key: 'growth',
  plan_name: 'Growth',
  status: 'trial',
  raw_status: 'trial',
  billing_frequency: 'monthly',
  currency: 'NGN',
  gateway: 'bachs',
  trial_ends_at: '2026-12-01 10:00:00',
  current_period_end: '2026-12-01 10:00:00',
  days_remaining: 15,
  hours_remaining: 350,
  is_trial: true,
  is_active: true,
  is_expired: false,
  is_final_warning: false,
  cancel_at_period_end: false,
  trial: {
    granted: true,
    is_active: true,
    is_final_warning: false,
    started_at: '2026-11-01 10:00:00',
    ends_at: '2026-12-01 10:00:00',
    days_remaining: 15,
    hours_remaining: 350,
  },
  current_period: {
    starts_at: '2026-11-01 10:00:00',
    ends_at: '2026-12-01 10:00:00',
    is_active: false,
  },
  network_coverage: {
    is_covered_by_parent: false,
    billing_mode: 'none',
    parent_tenant_id: null,
    parent_summary: null,
  },
  plan_details: growth,
  entitlements: entitlementData,
}

const payment: PaymentRecord = {
  payment_id: 'payment-1',
  transaction_ref: 'gath-reference-123',
  plan_key: 'growth',
  plan_name: 'Growth',
  billing_frequency: 'annual',
  amount: '31680.00',
  currency: 'NGN',
  status: 'pending',
  gateway: 'bachs',
  gateway_reference: null,
  paid_at: null,
  created_at: '2026-11-15 09:00:00',
}

const checkout: CheckoutSession = {
  payment_id: 'payment-2',
  transaction_ref: 'gath-reference-456',
  checkout_id: 'checkout-1',
  checkout_url: 'https://sandbox-checkout.bachs.io/pay/checkout-1',
  amount: '52800.00',
  currency: 'NGN',
  plan_key: 'network',
  plan_name: 'Enterprise',
  billing_frequency: 'annual',
  gateway: 'bachs',
  status: 'pending',
}

const verifiedPending: VerifiedPayment = {
  ...payment,
  checkout_id: 'checkout-1',
  period_start: null,
  period_end: null,
}

const cancellation: CancellationResult = {
  tenant_id: 'tenant-1',
  status: 'trial',
  cancel_at_period_end: true,
  access_until: '2026-12-01 10:00:00',
  message: 'Subscription will remain active until the end of the current billing cycle.',
}

const networkSummary: NetworkBillingSummary = {
  parent_tenant_id: 'tenant-1',
  billing_mode: 'centralized',
  parent_subscription: {
    ...subscription,
    plan_key: 'network',
    plan_name: 'Enterprise',
    plan_details: advanced,
  },
  network_allowance: {
    branch_limit: null,
    member_limit: null,
    branches_covered: 1,
    total_network_branches: 1,
    remaining_branch_allowance: null,
  },
  branches: [{
    tenant_id: 'tenant-branch-1',
    name: 'North campus',
    location: 'North',
    tenant_status: 'active',
    is_covered: true,
    responsible_payer: 'parent_network',
    billing_mode: 'parent',
    branch_subscription: {
      plan_key: 'starter',
      status: 'covered',
      renewal_date: '2026-12-01 10:00:00',
    },
  }],
}

const networkPreview: NetworkTransitionPreview = {
  is_noop: false,
  current_mode: 'centralized',
  target_mode: 'independent',
  consequences: {
    summary: 'Each branch will pay independently.',
    parent_responsibility: 'The parent retains network access.',
    branch_responsibility: 'Branches subscribe independently.',
    double_billing_protection: 'Current coverage remains through its period.',
    effective_date: 'Immediate policy change.',
  },
  affected_branches_count: 1,
  affected_branches: networkSummary.branches,
  parent_plan: 'Enterprise',
  requires_confirmation: true,
  message: null,
}

function renderBilling(role = 'super_admin', path = '/app/billing') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  const router = createMemoryRouter(
    [{ path: '/app/billing', element: <BillingPage /> }],
    { initialEntries: [path] },
  )
  return render(
    <QueryClientProvider client={queryClient}>
      <TenantAuthProvider>
        <SetTenantRole role={role} />
        <RouterProvider router={router} />
      </TenantAuthProvider>
    </QueryClientProvider>,
  )
}

function SetTenantRole({ role }: { role: string }) {
  const { setUser } = useTenantAuth()
  useEffect(() => setUser(createTenantTestUser(role)), [role, setUser])
  return null
}

function setDefaultResponses() {
  vi.mocked(getBillingPlans).mockResolvedValue(catalog)
  vi.mocked(getBillingStatus).mockResolvedValue(subscription)
  vi.mocked(getBillingEntitlements).mockResolvedValue(entitlementData)
  vi.mocked(getBillingHistory).mockResolvedValue([])
  vi.mocked(getNetworkBilling).mockResolvedValue(networkSummary)
  vi.mocked(initializeCheckout).mockResolvedValue(checkout)
  vi.mocked(verifyPayment).mockResolvedValue(verifiedPending)
  vi.mocked(cancelSubscription).mockResolvedValue(cancellation)
  vi.mocked(previewNetworkBillingTransition).mockResolvedValue(networkPreview)
  vi.mocked(confirmNetworkBillingTransition).mockResolvedValue({
    billing_mode: 'independent',
    message: 'Successfully transitioned to independent network billing.',
  })
  vi.mocked(detachNetworkBranch).mockResolvedValue({
    detachment_id: 'detach-1',
    parent_tenant_id: 'tenant-1',
    tenant_id: 'tenant-branch-1',
    organization_name: 'North campus',
    organization_slug: 'north-campus',
    administrator_user_id: 'branch-admin-1',
    administrator_name: 'Branch Administrator',
    plan_key: 'starter',
    monthly_price: 1500,
    subscription_status: 'expired',
    requires_checkout: true,
    preserved: {
      tenant_id_unchanged: true,
      members_events_finance_attendance_and_other_tenant_records: true,
      historical_parent_relationship: true,
      payment_references_and_paid_through_dates: false,
    },
    message: 'North campus converted into a standalone organization. Its data is preserved.',
  } satisfies BranchDetachmentResult)
}

afterEach(() => {
  vi.clearAllMocks()
  tenantTokenStore.clear()
  platformTokenStore.clear()
})

describe('billing and subscriptions', () => {
  it('renders authoritative subscription, entitlements, live plan values, and sandbox state', async () => {
    setDefaultResponses()
    renderBilling('pastor')

    expect(await screen.findByRole('heading', { name: 'Current subscription' })).toBeInTheDocument()
    expect(screen.getByText('Trial')).toBeInTheDocument()
    expect(screen.getByText('15')).toBeInTheDocument()
    expect(screen.getAllByText('NGN 3000').length).toBeGreaterThan(1)
    expect(screen.getByText('120 / Unlimited')).toBeInTheDocument()
    expect(screen.getByText(/Bachs sandbox environment/)).toBeInTheDocument()
    expect(screen.getByText('NGN 5000')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Continue with/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Request cancellation' })).not.toBeInTheDocument()
    expect(getNetworkBilling).not.toHaveBeenCalled()
  })

  it('starts server-priced checkout once and displays the returned pending session', async () => {
    setDefaultResponses()
    let finishCheckout: ((session: CheckoutSession) => void) | undefined
    vi.mocked(initializeCheckout).mockImplementation(() => new Promise((resolve) => {
      finishCheckout = resolve
    }))
    const user = userEvent.setup()
    renderBilling()

    await screen.findByRole('heading', { name: 'Current subscription' })
    await waitFor(() => expect(getBillingHistory).toHaveBeenCalledWith(100))
    await user.selectOptions(screen.getByLabelText('Billing period'), 'annual')
    expect(screen.getByText('NGN 52800')).toBeInTheDocument()
    const checkoutButton = screen.getByRole('button', { name: 'Continue with Enterprise' })
    await waitFor(() => expect(checkoutButton).toBeEnabled())
    await user.click(checkoutButton)

    await waitFor(() => expect(initializeCheckout).toHaveBeenCalledTimes(1))
    expect(vi.mocked(initializeCheckout).mock.calls[0]?.[0]).toEqual({
      plan_key: 'network',
      billing_frequency: 'annual',
    })
    expect(checkoutButton).toBeDisabled()
    await user.click(checkoutButton)
    expect(initializeCheckout).toHaveBeenCalledTimes(1)

    finishCheckout?.(checkout)
    expect(await screen.findByRole('link', { name: /Continue to Bachs checkout/ })).toHaveAttribute(
      'href',
      'https://sandbox-checkout.bachs.io/pay/checkout-1',
    )
    expect(screen.getByText(/Payment reference: gath-reference-456/)).toBeInTheDocument()
    expect(screen.getByText(/remains pending until Gatherly verifies it/)).toBeInTheDocument()
  })

  it('allows an expired organization to start a fresh checkout after an abandoned payment has expired', async () => {
    setDefaultResponses()
    vi.mocked(getBillingStatus).mockResolvedValue({
      ...subscription,
      status: 'expired',
      raw_status: 'expired',
      is_active: false,
      is_trial: false,
      is_expired: true,
    })
    vi.mocked(getBillingHistory).mockResolvedValue([{ ...payment, status: 'expired' }])
    const user = userEvent.setup()
    renderBilling()

    await user.click(await screen.findByRole('button', { name: 'Continue with Starter' }))

    await waitFor(() => expect(initializeCheckout).toHaveBeenCalledWith({
      plan_key: 'starter',
      billing_frequency: 'monthly',
    }, expect.anything()))
  })
  it('verifies a returned payment reference instead of trusting browser success status', async () => {
    setDefaultResponses()
    renderBilling('super_admin', '/app/billing?status=success&reference=gath-reference-123')

    expect(await screen.findByText(/Payment remains pending/)).toBeInTheDocument()
    expect(verifyPayment).toHaveBeenCalledWith('gath-reference-123', expect.anything())
    expect(screen.getByText('Payment remains pending. Your subscription has not been marked active by this page.')).toBeInTheDocument()
    expect(screen.getByText('Trial')).toBeInTheDocument()
    expect(screen.queryByText(/Payment confirmed by Gatherly/)).not.toBeInTheDocument()
  })

  it('requires confirmation before scheduling cancellation and refreshes subscription state', async () => {
    setDefaultResponses()
    const user = userEvent.setup()
    renderBilling()

    await user.click(await screen.findByRole('button', { name: 'Request cancellation' }))
    const dialog = within(screen.getByRole('dialog'))
    expect(dialog.getByRole('heading', { name: 'Schedule subscription cancellation?' })).toBeInTheDocument()
    expect(cancelSubscription).not.toHaveBeenCalled()
    fireEvent.change(dialog.getByLabelText('Reason (optional)'), { target: { value: 'Budget review' } })
    await user.click(dialog.getByRole('button', { name: 'Confirm cancellation' }))

    await waitFor(() => {
      expect(cancelSubscription).toHaveBeenCalledWith('Budget review', expect.anything())
    })
    expect(await screen.findByText(cancellation.message)).toBeInTheDocument()
    await waitFor(() => expect(getBillingStatus).toHaveBeenCalledTimes(2))
  })

  it('does not offer a separate checkout while a branch is covered by its parent', async () => {
    setDefaultResponses()
    vi.mocked(getBillingStatus).mockResolvedValue({
      ...subscription,
      tenant_id: 'tenant-branch-1',
      plan_key: 'branch_starter',
      plan_name: 'Branch Starter',
      network_coverage: {
        is_covered_by_parent: true,
        billing_mode: 'centralized',
        parent_tenant_id: 'tenant-1',
        parent_summary: {
          plan_key: 'network',
          status: 'active',
          renewal_date: '2026-12-01 10:00:00',
        },
      },
    })
    renderBilling('super_admin')

    expect(await screen.findByText(/Your parent organization currently covers this branch/)).toBeInTheDocument()
    expect(screen.getByText(/A separate checkout is not required/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Continue with Branch/ })).not.toBeInTheDocument()
    expect(initializeCheckout).not.toHaveBeenCalled()
  })

  it('blocks an Enterprise downgrade while child branches remain attached and preserves their data', async () => {
    setDefaultResponses()
    vi.mocked(getBillingStatus).mockResolvedValue({
      ...subscription,
      plan_key: 'network',
      plan_name: 'Enterprise',
      status: 'active',
      raw_status: 'active',
      plan_details: advanced,
    })
    vi.mocked(getNetworkBilling).mockResolvedValue(networkSummary)
    renderBilling('super_admin')

    expect(await screen.findByText(/1 attached branch/)).toBeInTheDocument()
    const growthCard = screen.getByRole('heading', { name: 'Growth' }).closest('article')
    expect(growthCard).not.toBeNull()
    expect(within(growthCard as HTMLElement).getByRole('button', { name: 'Resolve branches before downgrade' })).toBeDisabled()
    expect(initializeCheckout).not.toHaveBeenCalled()
  })

  it('previews network billing changes and requires explicit acknowledgement before confirmation', async () => {
    setDefaultResponses()
    vi.mocked(getNetworkBilling)
      .mockResolvedValueOnce(networkSummary)
      .mockResolvedValue({ ...networkSummary, billing_mode: 'independent' })
    const user = userEvent.setup()
    renderBilling('fellowship_coordinator')

    expect(await screen.findByText('North campus')).toBeInTheDocument()
    expect(screen.getByText('1 / Unlimited')).toBeInTheDocument()
    await user.selectOptions(screen.getByLabelText('Default for all branches'), 'independent')
    await user.click(screen.getByRole('button', { name: 'Preview billing change' }))
    expect(await screen.findByText('Each branch will pay independently.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Confirm network billing change' }))
    const dialog = within(screen.getByRole('dialog'))
    const confirmButton = dialog.getByRole('button', { name: 'Confirm change' })
    expect(confirmButton).toBeDisabled()
    fireEvent.change(dialog.getByLabelText('Notes (optional)'), { target: { value: 'Board approved' } })
    await user.click(dialog.getByLabelText(/I understand and approve/))
    await user.click(confirmButton)

    await waitFor(() => {
      expect(confirmNetworkBillingTransition).toHaveBeenCalledWith(
        'independent',
        'Board approved',
      )
    })
    expect(await screen.findByText('Successfully transitioned to independent network billing.')).toBeInTheDocument()
    await waitFor(() => expect(getNetworkBilling).toHaveBeenCalledTimes(2))
  })

  it('requires explicit acknowledgement before converting a branch into a standalone organization', async () => {
    setDefaultResponses()
    vi.mocked(getNetworkBilling)
      .mockResolvedValueOnce(networkSummary)
      .mockResolvedValue({ ...networkSummary, branches: [], network_allowance: {
        ...networkSummary.network_allowance,
        branches_covered: 0,
        total_network_branches: 0,
      } })
    const user = userEvent.setup()
    renderBilling()

    await user.click(await screen.findByRole('button', { name: 'Convert to standalone' }))
    const dialog = within(screen.getByRole('dialog', { name: 'Convert branch into a standalone organization?' }))
    await user.selectOptions(dialog.getByLabelText("New organization's subscription"), 'growth')
    expect(dialog.getByText(/Members, administrators, events, attendance, finance records/)).toBeInTheDocument()
    expect(dialog.getByText(/Starter — NGN 1,500\/month/)).toBeInTheDocument()
    const confirm = dialog.getByRole('button', { name: 'Confirm standalone conversion' })
    expect(confirm).toBeDisabled()

    await user.click(dialog.getByRole('checkbox'))
    expect(confirm).toBeEnabled()
    await user.click(confirm)

    await waitFor(() => expect(detachNetworkBranch).toHaveBeenCalledWith('tenant-branch-1', 'growth', ''))
    expect(await screen.findByText(/North campus converted into a standalone organization/)).toBeInTheDocument()
    expect(screen.getByText(/Organization administrator: Branch Administrator/)).toBeInTheDocument()
    await waitFor(() => expect(getNetworkBilling).toHaveBeenCalledTimes(2))
  })

  it('shows empty history and preserves status when an optional entitlement request fails', async () => {
    setDefaultResponses()
    vi.mocked(getBillingEntitlements).mockRejectedValue(new Error('Entitlement service unavailable'))
    renderBilling('pastor')

    expect(await screen.findByText('Entitlement service unavailable')).toBeInTheDocument()
    expect(screen.getByText('Trial')).toBeInTheDocument()
    expect(screen.getByText('No billing history')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Retry entitlements' })).toBeInTheDocument()
  })

  it('does not request billing data for roles without billing.view', async () => {
    setDefaultResponses()
    renderBilling('member')

    expect(await screen.findByRole('heading', { name: 'Billing access restricted' })).toBeInTheDocument()
    expect(getBillingPlans).not.toHaveBeenCalled()
    expect(getBillingStatus).not.toHaveBeenCalled()
    expect(getBillingEntitlements).not.toHaveBeenCalled()
    expect(getBillingHistory).not.toHaveBeenCalled()
    expect(getNetworkBilling).not.toHaveBeenCalled()
  })
})
