import type { AxiosResponse } from 'axios'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../../shared/api/api-error'
import { apiClient, scopedRequestHeaders } from '../../shared/api/api-client'
import {
  changePlatformOrganizationStatus,
  createPlatformAdmin,
  getPlatformAdmins,
  getPlatformBillingAnalytics,
  getPlatformDiagnostics,
  getPlatformSupportTicket,
  getPlatformSupportTickets,
  getPlatformAuditLogs,
  getPlatformProfile,
  grantPlatformPermission,
  hasPlatformPermission,
  platformAdminsQueryKey,
  platformAuditQueryKey,
  platformProfileQueryKey,
  revokePlatformPermission,
  setEnterpriseEntitlement,
  updatePlatformSupportTicket,
  type PlatformProfile,
} from './platform-admin-api'

const ownerProfile: PlatformProfile = {
  platform_user_id: 'platform-owner-1',
  email: 'owner@example.test',
  first_name: 'Platform',
  last_name: 'Owner',
  role: 'platform_owner',
  status: 'active',
  permissions: [],
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('platform administration API contracts', () => {
  it('loads the validated platform profile with the dedicated platform token scope', async () => {
    const request = vi.spyOn(apiClient, 'get').mockResolvedValue({
      data: {
        status: true,
        data: {
          ...ownerProfile,
        },
      },
    } as AxiosResponse)

    await expect(getPlatformProfile()).resolves.toEqual(ownerProfile)
    expect(request).toHaveBeenCalledWith('/platform/me', {
      headers: scopedRequestHeaders('platform'),
    })
  })

  it('rejects tenant roles and separates privileged cache keys by platform identity', async () => {
    const request = vi.spyOn(apiClient, 'get').mockResolvedValue({
      data: {
        status: true,
        data: { ...ownerProfile, role: 'super_admin' },
      },
    } as AxiosResponse)
    await expect(getPlatformProfile()).rejects.toThrow('invalid platform role')

    expect(platformProfileQueryKey('platform-admin-a')).not.toEqual(platformProfileQueryKey('platform-admin-b'))
    expect(platformAdminsQueryKey('platform-admin-a')).not.toEqual(platformAdminsQueryKey('platform-admin-b'))
    expect(platformAuditQueryKey('platform-admin-a')).not.toEqual(platformAuditQueryKey('platform-admin-b'))
    expect(request).toHaveBeenCalledOnce()
  })

  it('loads offset-based platform account pages and validates the array contract', async () => {
    const request = vi.spyOn(apiClient, 'get').mockResolvedValue({
      data: {
        status: true,
        data: [{
          platform_user_id: 'platform-admin-1',
          email: 'admin@example.test',
          first_name: 'Ada',
          last_name: 'Admin',
          role: 'platform_admin',
          status: 'active',
          created_at: '2026-11-17 10:00:00',
          updated_at: '2026-11-17 10:00:00',
          permissions: ['platform.admins.read'],
        }],
      },
    } as AxiosResponse)

    const result = await getPlatformAdmins({ limit: 25, offset: 50 })
    expect(result[0]?.platform_user_id).toBe('platform-admin-1')
    expect(request).toHaveBeenCalledWith('/platform/admins', {
      headers: scopedRequestHeaders('platform'),
      params: { limit: 25, offset: 50 },
    })
  })

  it('creates an administrator through the actual create-admin controller action path', async () => {
    const request = vi.spyOn(apiClient, 'post').mockResolvedValue({
      data: {
        status: true,
        data: {
          platform_user_id: 'platform-admin-2',
          email: 'new@example.test',
          first_name: 'New',
          last_name: 'Admin',
          role: 'platform_admin',
          status: 'active',
        },
      },
    } as AxiosResponse)
    const payload = {
      email: 'new@example.test',
      password: 'a-secure-password',
      first_name: 'New',
      last_name: 'Admin',
      role: 'platform_admin' as const,
    }

    await expect(createPlatformAdmin(payload)).resolves.toMatchObject({
      platform_user_id: 'platform-admin-2',
      role: 'platform_admin',
    })
    expect(request).toHaveBeenCalledWith('/platform/create-admin', payload, {
      headers: scopedRequestHeaders('platform'),
    })
  })

  it('uses the verified grant and revoke actions with validated permissions', async () => {
    const request = vi.spyOn(apiClient, 'post').mockResolvedValue({
      data: {
        status: true,
        data: {
          platform_user_id: 'platform-admin-2',
          granted_permission: 'platform.audit.read',
          all_permissions: ['platform.audit.read'],
        },
      },
    } as AxiosResponse)

    await grantPlatformPermission('platform-admin-2', 'platform.audit.read')
    await revokePlatformPermission('platform-admin-2', 'platform.audit.read')

    expect(request).toHaveBeenNthCalledWith(1, '/platform/assign-permission', {
      target_user_id: 'platform-admin-2',
      permission: 'platform.audit.read',
    }, { headers: scopedRequestHeaders('platform') })
    expect(request).toHaveBeenNthCalledWith(2, '/platform/revoke-permission', {
      target_user_id: 'platform-admin-2',
      permission: 'platform.audit.read',
    }, { headers: scopedRequestHeaders('platform') })
  })

  it('requests filtered audit pages using only supported filters', async () => {
    const request = vi.spyOn(apiClient, 'get').mockResolvedValue({
      data: {
        status: true,
        data: [{
          audit_id: 'pau-1',
          actor_id: 'platform-admin-1',
          actor_role: 'platform_admin',
          action: 'platform.permission.grant',
          resource_type: 'platform_user',
          resource_id: 'platform-admin-2',
          target_tenant_id: null,
          outcome: 'success',
          created_at: '2026-11-17 10:00:00',
          ip_address: '192.0.2.1',
          user_agent: 'private client detail',
          details: { permission: 'platform.audit.read' },
        }],
      },
    } as AxiosResponse)

    const rows = await getPlatformAuditLogs({
      limit: 50,
      offset: 0,
      filters: {
        actor_id: ' platform-admin-1 ',
        action: 'platform.permission.grant',
        target_tenant_id: '',
        outcome: 'success',
      },
    })

    expect(rows).toEqual([{
      audit_id: 'pau-1',
      actor_id: 'platform-admin-1',
      actor_role: 'platform_admin',
      action: 'platform.permission.grant',
      resource_type: 'platform_user',
      resource_id: 'platform-admin-2',
      target_tenant_id: null,
      outcome: 'success',
      created_at: '2026-11-17 10:00:00',
    }])
    expect(request).toHaveBeenCalledWith('/platform/audit-logs', {
      headers: scopedRequestHeaders('platform'),
      params: {
        limit: 50,
        offset: 0,
        actor_id: 'platform-admin-1',
        action: 'platform.permission.grant',
        outcome: 'success',
      },
    })
  })

  it('calls the platform-only entitlement action and validates the returned tenant', async () => {
    const request = vi.spyOn(apiClient, 'post').mockResolvedValue({
      data: {
        status: true,
        data: {
          tenant_id: 'tenant-1',
          is_custom_enterprise: true,
          plan_name: 'Advanced',
          subscription_status: 'active',
          effective_additional_branches: 20,
        },
      },
    } as AxiosResponse)

    await expect(setEnterpriseEntitlement({
      tenant_id: 'tenant-1',
      custom_additional_branch_limit: 20,
      notes: 'Approved agreement',
    })).resolves.toEqual({
      tenant_id: 'tenant-1',
      plan_name: 'Advanced',
      subscription_status: 'active',
      effective_additional_branches: 20,
    })
    expect(request).toHaveBeenCalledWith('/billing/setEnterpriseEntitlement', {
      tenant_id: 'tenant-1',
      custom_additional_branch_limit: 20,
      notes: 'Approved agreement',
    }, {
      headers: scopedRequestHeaders('platform'),
    })
  })

  it('rejects malformed administrator and audit payloads while accepting empty arrays', async () => {
    const request = vi.spyOn(apiClient, 'get')
    request.mockResolvedValueOnce({ data: { status: true, data: [] } } as AxiosResponse)
    await expect(getPlatformAdmins()).resolves.toEqual([])

    request.mockResolvedValueOnce({ data: { status: true, data: { admins: [] } } } as AxiosResponse)
    await expect(getPlatformAdmins()).rejects.toThrow('invalid platform administrator list')

    request.mockResolvedValueOnce({
      data: { status: true, data: [{ audit_id: 'pau-2', outcome: 'success' }] },
    } as AxiosResponse)
    await expect(getPlatformAuditLogs()).rejects.toThrow('invalid platform audit actor ID')
  })

  it('honors backend role semantics and maps the enterprise compatibility permission', () => {
    expect(hasPlatformPermission(ownerProfile, 'platform.audit.read')).toBe(true)
    expect(hasPlatformPermission({
      ...ownerProfile,
      role: 'platform_admin',
      permissions: ['entitlements.enterprise.manage'],
    }, 'platform.entitlements.manage')).toBe(true)
    expect(hasPlatformPermission({
      ...ownerProfile,
      role: 'platform_admin',
      permissions: [],
    }, 'platform.admins.manage')).toBe(false)
  })

  it('suspends and reactivates an organisation with explicit confirmation and a reason', async () => {
    const request = vi.spyOn(apiClient, 'post').mockResolvedValue({
      data: { status: true, data: { tenant_id: 'tenant-1', status: 'suspended' } },
    } as AxiosResponse)
    await expect(changePlatformOrganizationStatus('tenant-1', 'suspend-organization', 'Repeated policy violations')).resolves.toEqual({
      tenant_id: 'tenant-1', status: 'suspended',
    })
    expect(request).toHaveBeenCalledWith('/platform/suspend-organization/tenant-1', {
      confirm: true, reason: 'Repeated policy violations',
    }, { headers: scopedRequestHeaders('platform') })
  })

  it('loads billing analytics and safe system diagnostics', async () => {
    const request = vi.spyOn(apiClient, 'get')
    request.mockResolvedValueOnce({
      data: { status: true, data: {
        summary: { total_transactions: 4, successful_transactions: 3, pending_transactions: 1, failed_transactions: 0, cancelled_transactions: 0, lifetime_successful_revenue: 9000, trailing_12_month_revenue: 9000 },
        monthly_revenue: [{ month: '2026-12', transactions: 3, revenue: 9000 }],
        plans: [{ plan_key: 'growth', plan_name: 'Growth', organisations: 3, active_subscriptions: 2, trial_subscriptions: 1, past_due_subscriptions: 0, estimated_monthly_recurring_revenue: 10000 }],
        currency: 'NGN', generated_at: '2026-12-19T12:00:00+01:00', revenue_basis: 'Successful payments',
      } },
    } as AxiosResponse)
    request.mockResolvedValueOnce({
      data: { status: true, data: {
        overall_status: 'healthy',
        checks: {
          api: { status: 'healthy' }, database: { status: 'healthy' },
          schema: { status: 'healthy', tables: { tenants: true }, missing_tables: [] },
          runtime: { status: 'healthy', php_version: '8.3', environment: 'production', timezone: 'Africa/Lagos' },
        },
        generated_at: '2026-12-19T12:00:00+01:00',
      } },
    } as AxiosResponse)
    await expect(getPlatformBillingAnalytics()).resolves.toMatchObject({ summary: { successful_transactions: 3 } })
    await expect(getPlatformDiagnostics()).resolves.toMatchObject({ overall_status: 'healthy' })
    expect(request).toHaveBeenNthCalledWith(1, '/platform/billing-analytics', { headers: scopedRequestHeaders('platform') })
    expect(request).toHaveBeenNthCalledWith(2, '/platform/diagnostics', { headers: scopedRequestHeaders('platform') })
  })

  it('loads support queue and ticket conversation, then saves a support update', async () => {
    const get = vi.spyOn(apiClient, 'get')
    get.mockResolvedValueOnce({
      data: { status: true, data: { items: [], pagination: { limit: 50, offset: 0, has_more: false } } },
    } as AxiosResponse)
    get.mockResolvedValueOnce({
      data: { status: true, data: {
        ticket_id: 'tkt-1', tenant_id: 'tenant-1', organisation_name: 'Grace Fellowship',
        subject: 'Unable to access reports', category: 'technical', priority: 'high', status: 'open',
        assigned_platform_user_id: null, assignee_name: null, last_message_at: null,
        created_at: '2026-12-19', updated_at: '2026-12-19', public_message_count: 1,
        contact_email: 'office@example.test', contact_phone: null,
        messages: [{ message_id: 'msg-1', author_type: 'tenant', author_id: 'user-1', body: 'Please assist us.', is_internal: 0, created_at: '2026-12-19' }],
      } },
    } as AxiosResponse)
    await expect(getPlatformSupportTickets()).resolves.toMatchObject({ items: [], pagination: { has_more: false } })
    await expect(getPlatformSupportTicket('tkt-1')).resolves.toMatchObject({ subject: 'Unable to access reports', messages: [{ body: 'Please assist us.' }] })

    const post = vi.spyOn(apiClient, 'post').mockResolvedValue({
      data: { status: true, data: { ticket_id: 'tkt-1', status: 'in_progress', priority: 'high' } },
    } as AxiosResponse)
    await expect(updatePlatformSupportTicket('tkt-1', { status: 'in_progress', priority: 'high', message: 'We are investigating.', is_internal: true })).resolves.toBeUndefined()
    expect(post).toHaveBeenCalledWith('/platform/update-support-ticket/tkt-1', {
      status: 'in_progress', priority: 'high', message: 'We are investigating.', is_internal: true,
    }, { headers: scopedRequestHeaders('platform') })
  })

  it('does not swallow forbidden platform API responses', async () => {
    const forbidden = new ApiError('Access denied: missing platform permission', 403, null, null)
    vi.spyOn(apiClient, 'get').mockRejectedValue(forbidden)

    await expect(getPlatformAdmins()).rejects.toBe(forbidden)
  })
})
