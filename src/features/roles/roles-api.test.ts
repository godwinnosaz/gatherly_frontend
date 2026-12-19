import type { AxiosResponse } from 'axios'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { apiClient, scopedRequestHeaders } from '../../shared/api/api-client'
import {
  createTenantRole,
  getTenantRoleAssignments,
  getTenantRoleCatalog,
  inviteTenantRole,
  revokeTenantRole,
  updateTenantRolePermissions,
} from './roles-api'

afterEach(() => vi.restoreAllMocks())

describe('tenant role management API', () => {
  it('loads the role catalogue and assignable permission list in tenant scope', async () => {
    const request = vi.spyOn(apiClient, 'get').mockResolvedValue({
      data: {
        status: true,
        data: {
          roles: [{ role_id: 4, role_key: 'secretary', name: 'Secretary', permissions: [] }],
          permissions: [{ permission_key: 'members.create', resource: 'members', action: 'create', description: 'Create members' }],
        },
      },
    } as AxiosResponse)

    await expect(getTenantRoleCatalog()).resolves.toMatchObject({
      roles: [{ role_id: 4, role_key: 'secretary' }],
      permissions: [{ permission_key: 'members.create' }],
    })
    expect(request).toHaveBeenCalledWith('/roles', { headers: scopedRequestHeaders('tenant') })
  })

  it('loads active assignments for the current organization', async () => {
    const request = vi.spyOn(apiClient, 'get').mockResolvedValue({
      data: { status: true, data: { assignments: [{ assignment_id: 8, role_key: 'secretary' }] } },
    } as AxiosResponse)

    await expect(getTenantRoleAssignments()).resolves.toEqual([
      { assignment_id: 8, role_key: 'secretary' },
    ])
    expect(request).toHaveBeenCalledWith('/roles/assignments', { headers: scopedRequestHeaders('tenant') })
  })

  it('creates a custom role with an explicit permission bundle', async () => {
    const request = vi.spyOn(apiClient, 'post').mockResolvedValue({
      data: { status: true, data: { role_id: 22 } },
    } as AxiosResponse)
    const payload = {
      name: 'Welcome Team',
      description: 'Manages first-time guests',
      dashboard_key: 'general',
      permissions: ['members.create'],
    }

    await expect(createTenantRole(payload)).resolves.toBe(22)
    expect(request).toHaveBeenCalledWith('/roles/create', payload, {
      headers: scopedRequestHeaders('tenant'),
    })
  })

  it('invites or assigns a role with the selected scope', async () => {
    const request = vi.spyOn(apiClient, 'post').mockResolvedValue({
      data: { status: true, data: { email_sent: true, role: 'regional_supervisor' } },
    } as AxiosResponse)
    const payload = {
      email: 'supervisor@example.org',
      role_id: 9,
      scope_type: 'region' as const,
      scope_id: 'region-1',
    }

    await expect(inviteTenantRole(payload)).resolves.toMatchObject({ email_sent: true })
    expect(request).toHaveBeenCalledWith('/roles/invite', payload, {
      headers: scopedRequestHeaders('tenant'),
    })
  })

  it('updates permissions and revokes a selected assignment', async () => {
    const request = vi.spyOn(apiClient, 'post').mockResolvedValue({
      data: { status: true, data: {} },
    } as AxiosResponse)

    await updateTenantRolePermissions(9, ['attendance.mark'])
    await revokeTenantRole('user-4', 17)

    expect(request).toHaveBeenNthCalledWith(1, '/roles/permissions', {
      role_id: 9,
      permissions: ['attendance.mark'],
    }, { headers: scopedRequestHeaders('tenant') })
    expect(request).toHaveBeenNthCalledWith(2, '/roles/remove', {
      target_user_id: 'user-4',
      assignment_id: 17,
    }, { headers: scopedRequestHeaders('tenant') })
  })
})
