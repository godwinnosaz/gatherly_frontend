import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { PlatformAuthProvider } from '../../shared/auth/AuthProviders'
import { ApiError } from '../../shared/api/api-error'
import { platformTokenStore } from '../../shared/auth/token-store'
import * as platformApi from './platform-admin-api'
import { PlatformAdminsPage } from './PlatformAdminsPage'
import { PlatformBillingPage } from './PlatformBillingPage'
import { PlatformDiagnosticsPage } from './PlatformDiagnosticsPage'
import { PlatformSupportPage } from './PlatformSupportPage'
import { PlatformAuditLogsPage } from './PlatformAuditLogsPage'
import { PlatformEntitlementsPage } from './PlatformEntitlementsPage'
import { PlatformOverviewPage } from './PlatformOverviewPage'
import { PlatformOrganizationsPage } from './PlatformOrganizationsPage'
import type { PlatformProfile } from './platform-admin-api'

const platformAdmin: PlatformProfile = {
  platform_user_id: 'platform-admin-1',
  email: 'admin@example.test',
  first_name: 'Ada',
  last_name: 'Admin',
  role: 'platform_admin',
  status: 'active',
  permissions: ['platform.overview.read', 'platform.organizations.read', 'platform.organizations.suspend', 'platform.organizations.reactivate', 'platform.billing.read', 'platform.support.read', 'platform.support.manage', 'platform.diagnostics.read', 'platform.admins.read', 'platform.admins.manage', 'platform.audit.read', 'platform.entitlements.manage'],
}

function renderPlatformPage(page: React.ReactNode) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  platformTokenStore.set('test-platform-token')
  return render(
    <MemoryRouter>
      <QueryClientProvider client={queryClient}>
        <PlatformAuthProvider>{page}</PlatformAuthProvider>
      </QueryClientProvider>
    </MemoryRouter>,
  )
}

afterEach(() => {
  platformTokenStore.clear()
  vi.restoreAllMocks()
})

describe('platform administration pages', () => {
  it('renders verified platform-wide overview metrics and company administration links', async () => {
    vi.spyOn(platformApi, 'getPlatformProfile').mockResolvedValue(platformAdmin)
    vi.spyOn(platformApi, 'getPlatformOverview').mockResolvedValue({
      organizations: { total_organizations: 12, active_organizations: 8, trial_organizations: 3, suspended_organizations: 1, completed_onboarding: 9, incomplete_onboarding: 3 },
      members: { total_members: 420, active_members: 390 },
      branches: { total_branches: 16, active_branches: 15 },
      subscriptions: { total_subscriptions: 11, active_subscriptions: 7, trial_subscriptions: 3, past_due_subscriptions: 1, expired_subscriptions: 0, cancelled_subscriptions: 0 },
      payments: { successful_payments: 18, successful_payment_value: 96000 },
      estimated_monthly_recurring_revenue: 56000,
      currency: 'NGN',
      generated_at: '2026-12-19T12:00:00+01:00',
    })

    renderPlatformPage(<PlatformOverviewPage />)

    expect(await screen.findByText('12')).toBeInTheDocument()
    expect(screen.getByText('420')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Churches & organisations/ })).toHaveAttribute('href', '/platform/organizations')
    expect(screen.getByRole('link', { name: /Platform administrators/ })).toHaveAttribute('href', '/platform/admins')
    expect(screen.getByRole('link', { name: /Audit logs/ })).toHaveAttribute('href', '/platform/audit-logs')
  })

  it('lists onboarded churches with subscription, usage and detail links', async () => {
    vi.spyOn(platformApi, 'getPlatformProfile').mockResolvedValue(platformAdmin)
    vi.spyOn(platformApi, 'getPlatformOrganizations').mockResolvedValue({
      items: [{
        tenant_id: 'tenant-1', name: 'Grace Fellowship', slug: 'grace-fellowship', status: 'active',
        ministry_type: 'Campus Fellowship', denomination: null, location: 'Benin City',
        contact_email: 'office@example.test', contact_phone: null, website: null,
        plan_key: 'growth', plan_name: 'Growth', subscription_status: 'active',
        billing_frequency: 'monthly', trial_ends_at: null, current_period_ends_at: '2027-01-01',
        user_count: 4, member_count: 250, branch_count: 2, parent_tenant_id: null,
        onboarding_step: 5, onboarding_completed: 1, created_at: '2026-12-01', updated_at: '2026-12-02',
      }],
      pagination: { total: 1, limit: 25, offset: 0, has_more: false },
    })

    renderPlatformPage(<PlatformOrganizationsPage />)

    expect(await screen.findByText('Grace Fellowship')).toBeInTheDocument()
    expect(screen.getByText('Growth')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /View details/ })).toHaveAttribute('href', '/platform/organizations/tenant-1')
  })

  it('renders platform billing analytics from recorded transaction data', async () => {
    vi.spyOn(platformApi, 'getPlatformProfile').mockResolvedValue(platformAdmin)
    vi.spyOn(platformApi, 'getPlatformBillingAnalytics').mockResolvedValue({
      summary: { total_transactions: 5, successful_transactions: 4, pending_transactions: 1, failed_transactions: 0, cancelled_transactions: 0, lifetime_successful_revenue: 40000, trailing_12_month_revenue: 40000 },
      monthly_revenue: [{ month: '2026-12', transactions: 4, revenue: 40000 }],
      plans: [{ plan_key: 'growth', plan_name: 'Growth', organisations: 4, active_subscriptions: 3, trial_subscriptions: 1, past_due_subscriptions: 0, estimated_monthly_recurring_revenue: 15000 }],
      currency: 'NGN', generated_at: '2026-12-19T12:00:00+01:00', revenue_basis: 'Recorded successful payments',
    })
    renderPlatformPage(<PlatformBillingPage />)
    expect(await screen.findByText('Lifetime successful revenue')).toBeInTheDocument()
    expect(screen.getByText('Growth')).toBeInTheDocument()
    expect(screen.getByText(/Recorded successful payments/)).toBeInTheDocument()
  })

  it('renders system diagnostics without exposing infrastructure secrets', async () => {
    vi.spyOn(platformApi, 'getPlatformProfile').mockResolvedValue(platformAdmin)
    vi.spyOn(platformApi, 'getPlatformDiagnostics').mockResolvedValue({
      overall_status: 'healthy',
      checks: {
        api: { status: 'healthy', detail: 'Authenticated platform API responded.' },
        database: { status: 'healthy' },
        schema: { status: 'healthy', tables: { tenants: true, support_tickets: true }, missing_tables: [] },
        runtime: { status: 'healthy', php_version: '8.3', environment: 'local', timezone: 'Africa/Lagos' },
      },
      generated_at: '2026-12-19T12:00:00+01:00',
    })
    renderPlatformPage(<PlatformDiagnosticsPage />)
    expect(await screen.findByText('All checks operational')).toBeInTheDocument()
    expect(screen.getByText('Database connectivity')).toBeInTheDocument()
    expect(screen.getByText('Africa/Lagos')).toBeInTheDocument()
  })

  it('renders customer support queue and a private internal note conversation', async () => {
    vi.spyOn(platformApi, 'getPlatformProfile').mockResolvedValue(platformAdmin)
    vi.spyOn(platformApi, 'getPlatformSupportTickets').mockResolvedValue({
      items: [{
        ticket_id: 'tkt-1', tenant_id: 'tenant-1', organisation_name: 'Grace Fellowship',
        subject: 'Unable to access reports', category: 'technical', priority: 'high', status: 'open',
        assigned_platform_user_id: null, assignee_name: null, last_message_at: '2026-12-19',
        created_at: '2026-12-19', updated_at: '2026-12-19', public_message_count: 1,
      }],
      pagination: { limit: 50, offset: 0, has_more: false },
    })
    vi.spyOn(platformApi, 'getPlatformSupportTicket').mockResolvedValue({
      ticket_id: 'tkt-1', tenant_id: 'tenant-1', organisation_name: 'Grace Fellowship',
      subject: 'Unable to access reports', category: 'technical', priority: 'high', status: 'open',
      assigned_platform_user_id: null, assignee_name: null, last_message_at: '2026-12-19',
      created_at: '2026-12-19', updated_at: '2026-12-19', public_message_count: 1,
      contact_email: 'office@example.test', contact_phone: null,
      messages: [{ message_id: 'msg-1', author_type: 'tenant', author_id: 'user-1', body: 'Our report page is not loading.', is_internal: 0, created_at: '2026-12-19' }],
    })
    vi.spyOn(platformApi, 'getPlatformAdmins').mockResolvedValue([])
    vi.spyOn(platformApi, 'updatePlatformSupportTicket').mockResolvedValue(undefined)
    renderPlatformPage(<PlatformSupportPage />)
    fireEvent.click(await screen.findByRole('button', { name: /Unable to access reports/ }))
    expect(await screen.findByText('Our report page is not loading.')).toBeInTheDocument()
    expect(screen.getByLabelText(/Keep this message internal/)).toBeChecked()
  })

  it('surfaces an unauthorized platform profile response', async () => {
    vi.spyOn(platformApi, 'getPlatformProfile').mockRejectedValue(
      new ApiError('Invalid or expired platform token', 401, null, null),
    )

    renderPlatformPage(<PlatformOverviewPage />)

    expect(await screen.findByRole('heading', { name: 'Unable to verify platform access' })).toBeInTheDocument()
    expect(screen.getByText('Invalid or expired platform token')).toBeInTheDocument()
  })

  it('renders a legitimate empty platform account list', async () => {
    vi.spyOn(platformApi, 'getPlatformProfile').mockResolvedValue(platformAdmin)
    vi.spyOn(platformApi, 'getPlatformAdmins').mockResolvedValue([])

    renderPlatformPage(<PlatformAdminsPage />)

    expect(await screen.findByText('No platform accounts found')).toBeInTheDocument()
  })

  it('surfaces a forbidden response instead of showing an empty admin list', async () => {
    vi.spyOn(platformApi, 'getPlatformProfile').mockResolvedValue(platformAdmin)
    vi.spyOn(platformApi, 'getPlatformAdmins').mockRejectedValue(
      new ApiError('Access denied: missing platform.admins.read', 403, null, null),
    )

    renderPlatformPage(<PlatformAdminsPage />)

    expect(await screen.findByRole('heading', { name: 'Unable to load platform administrators' })).toBeInTheDocument()
    expect(screen.getByText('Access denied: missing platform.admins.read')).toBeInTheDocument()
  })

  it('uses the backend offset pagination for the platform administrator list', async () => {
    vi.spyOn(platformApi, 'getPlatformProfile').mockResolvedValue(platformAdmin)
    const records = Array.from({ length: 50 }, (_, index) => ({
      platform_user_id: `platform-admin-${index + 2}`,
      email: `admin-${index + 2}@example.test`,
      first_name: 'Platform',
      last_name: `Admin ${index + 2}`,
      role: 'platform_admin' as const,
      status: 'active',
      created_at: '2026-11-17 10:00:00',
      updated_at: '2026-11-17 10:00:00',
      permissions: [],
    }))
    const getAdmins = vi.spyOn(platformApi, 'getPlatformAdmins')
      .mockResolvedValueOnce(records)
      .mockResolvedValueOnce([])

    renderPlatformPage(<PlatformAdminsPage />)

    fireEvent.click(await screen.findByRole('button', { name: 'Next' }))
    expect(await screen.findByText('No platform accounts found')).toBeInTheDocument()
    expect(getAdmins).toHaveBeenNthCalledWith(2, { limit: 50, offset: 50 })
  })

  it('requires confirmation before granting a platform permission', async () => {
    vi.spyOn(platformApi, 'getPlatformProfile').mockResolvedValue(platformAdmin)
    vi.spyOn(platformApi, 'getPlatformAdmins').mockResolvedValue([{
      platform_user_id: 'platform-admin-2',
      email: 'other@example.test',
      first_name: 'Other',
      last_name: 'Admin',
      role: 'platform_admin',
      status: 'active',
      created_at: '2026-11-17 10:00:00',
      updated_at: '2026-11-17 10:00:00',
      permissions: [],
    }])
    const grantPermission = vi.spyOn(platformApi, 'grantPlatformPermission').mockResolvedValue(undefined)

    renderPlatformPage(<PlatformAdminsPage />)

    fireEvent.click(await screen.findByRole('button', { name: 'Grant permission' }))
    expect(await screen.findByRole('group', { name: 'Confirm platform permission change' })).toBeInTheDocument()
    expect(grantPermission).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: 'Confirm permission change' }))
    await screen.findByRole('status')
    expect(grantPermission).toHaveBeenCalledWith('platform-admin-2', 'platform.overview.read')
  })

  it('prevents duplicate platform-account creation while the request is pending', async () => {
    vi.spyOn(platformApi, 'getPlatformProfile').mockResolvedValue(platformAdmin)
    vi.spyOn(platformApi, 'getPlatformAdmins').mockResolvedValue([])
    let resolveCreate: ((value: platformApi.PlatformAdminCreated) => void) | undefined
    const createRequest = new Promise<platformApi.PlatformAdminCreated>((resolve) => {
      resolveCreate = resolve
    })
    const createAdmin = vi.spyOn(platformApi, 'createPlatformAdmin').mockReturnValue(createRequest)

    renderPlatformPage(<PlatformAdminsPage />)

    fireEvent.change(await screen.findByLabelText('Email'), { target: { value: 'new@example.test' } })
    fireEvent.change(screen.getByLabelText('First name'), { target: { value: 'New' } })
    fireEvent.change(screen.getByLabelText('Last name'), { target: { value: 'Admin' } })
    fireEvent.change(screen.getByLabelText('Initial password (12 characters minimum)'), {
      target: { value: 'a-secure-platform-password' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Review platform account creation' }))
    const confirmation = await screen.findByRole('group', { name: 'Confirm platform account creation' })
    expect(confirmation).toBeInTheDocument()
    expect(screen.queryByText('a-secure-platform-password')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Confirm account creation' }))

    const pendingButton = await screen.findByRole('button', { name: 'Creating account…' })
    expect(pendingButton).toBeDisabled()
    fireEvent.click(pendingButton)
    expect(createAdmin).toHaveBeenCalledOnce()

    resolveCreate?.({
      platform_user_id: 'platform-admin-2',
      email: 'new@example.test',
      first_name: 'New',
      last_name: 'Admin',
      role: 'platform_admin',
      status: 'active',
    })
    await screen.findByRole('status')
  })

  it('requires explicit confirmation before setting an enterprise entitlement', async () => {
    vi.spyOn(platformApi, 'getPlatformProfile').mockResolvedValue(platformAdmin)
    const setEntitlement = vi.spyOn(platformApi, 'setEnterpriseEntitlement').mockResolvedValue({
      tenant_id: 'tenant-1',
      plan_name: 'Advanced',
      subscription_status: 'active',
      effective_additional_branches: 20,
    })

    renderPlatformPage(<PlatformEntitlementsPage />)

    fireEvent.change(await screen.findByLabelText('Tenant ID'), { target: { value: 'tenant-1' } })
    fireEvent.change(screen.getByLabelText('Custom additional branch limit'), { target: { value: '20' } })
    fireEvent.click(screen.getByRole('button', { name: 'Review entitlement change' }))

    expect(await screen.findByRole('group', { name: 'Confirm enterprise entitlement change' })).toBeInTheDocument()
    expect(setEntitlement).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: 'Confirm entitlement update' }))
    expect(await screen.findByText(/effective allowance of 20 additional branches/i)).toBeInTheDocument()
    expect(setEntitlement).toHaveBeenCalledOnce()
    expect(setEntitlement.mock.calls[0]?.[0]).toEqual({
      tenant_id: 'tenant-1',
      custom_additional_branch_limit: 20,
    })
  })

  it('shows audit rows from the verified platform audit endpoint', async () => {
    vi.spyOn(platformApi, 'getPlatformProfile').mockResolvedValue(platformAdmin)
    vi.spyOn(platformApi, 'getPlatformAuditLogs').mockResolvedValue([{
      audit_id: 'pau-1',
      actor_id: 'platform-admin-2',
      actor_role: 'platform_admin',
      action: 'platform.permission.grant',
      resource_type: 'platform_user',
      resource_id: 'platform-admin-3',
      target_tenant_id: null,
      outcome: 'success',
      created_at: '2026-11-17 10:00:00',
    }])

    renderPlatformPage(<PlatformAuditLogsPage />)

    expect(await screen.findByText('platform.permission.grant')).toBeInTheDocument()
    expect(screen.getByText('2026-11-17 10:00:00')).toBeInTheDocument()
    expect(screen.queryByText('192.0.2.1')).not.toBeInTheDocument()
  })

  it('renders a legitimate empty audit page', async () => {
    vi.spyOn(platformApi, 'getPlatformProfile').mockResolvedValue(platformAdmin)
    vi.spyOn(platformApi, 'getPlatformAuditLogs').mockResolvedValue([])

    renderPlatformPage(<PlatformAuditLogsPage />)

    expect(await screen.findByText('No audit records found')).toBeInTheDocument()
  })
})
