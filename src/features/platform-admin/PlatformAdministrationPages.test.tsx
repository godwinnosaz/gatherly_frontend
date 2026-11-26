import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { PlatformAuthProvider } from '../../shared/auth/AuthProviders'
import { ApiError } from '../../shared/api/api-error'
import { platformTokenStore } from '../../shared/auth/token-store'
import * as platformApi from './platform-admin-api'
import { PlatformAdminsPage } from './PlatformAdminsPage'
import { PlatformAuditLogsPage } from './PlatformAuditLogsPage'
import { PlatformEntitlementsPage } from './PlatformEntitlementsPage'
import { PlatformOverviewPage } from './PlatformOverviewPage'
import type { PlatformProfile } from './platform-admin-api'

const platformAdmin: PlatformProfile = {
  platform_user_id: 'platform-admin-1',
  email: 'admin@example.test',
  first_name: 'Ada',
  last_name: 'Admin',
  role: 'platform_admin',
  status: 'active',
  permissions: ['platform.admins.read', 'platform.admins.manage', 'platform.audit.read', 'platform.entitlements.manage'],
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
  it('shows only verified platform capabilities and no invented overview metrics', async () => {
    vi.spyOn(platformApi, 'getPlatformProfile').mockResolvedValue(platformAdmin)

    renderPlatformPage(<PlatformOverviewPage />)

    expect(await screen.findByText('Ada Admin')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Platform administrators' })).toHaveAttribute('href', '/platform/admins')
    expect(screen.getByRole('link', { name: 'Administrative audit logs' })).toHaveAttribute('href', '/platform/audit-logs')
    expect(screen.getByText(/does not expose a platform-wide organization directory/i)).toBeInTheDocument()
    expect(screen.queryByText(/total organizations/i)).not.toBeInTheDocument()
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
    expect(grantPermission).toHaveBeenCalledWith('platform-admin-2', 'platform.admins.read')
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
