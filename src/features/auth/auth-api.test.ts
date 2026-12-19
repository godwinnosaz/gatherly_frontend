import type { AxiosResponse } from 'axios'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { apiClient, scopedRequestHeaders } from '../../shared/api/api-client'
import {
  getPlatformProfile,
  getTenantProfile,
  loginPlatform,
  loginTenant,
  logout,
  registerTenant,
  switchTenantRole,
} from './auth-api'

describe('authentication API contract wiring', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('uses the tenant endpoint and keeps tenant auth scope explicit', async () => {
    const response = {
      data: {
        status: true,
        data: {
          access_token: 'tenant-access-token',
          user: { user_id: 'tenant-user', tenant_id: 'tenant-a' },
        },
      },
    } as AxiosResponse
    const request = vi.spyOn(apiClient, 'post').mockResolvedValue(response)

    await expect(loginTenant('member@example.com', 'password')).resolves.toEqual({
      accessToken: 'tenant-access-token',
      user: { user_id: 'tenant-user', tenant_id: 'tenant-a' },
    })
    expect(request).toHaveBeenCalledWith('/auth/login', {
      email: 'member@example.com',
      password: 'password',
    }, { headers: scopedRequestHeaders('tenant') })
  })

  it('accepts a generic registration acknowledgement without an access token', async () => {
    const request = vi.spyOn(apiClient, 'post').mockResolvedValue({
      data: {
        status: true,
        data: { next_step: 'login' },
      },
    } as AxiosResponse)

    await expect(
      registerTenant('member@example.com', 'password-at-least-12', 'Gatherly Group'),
    ).resolves.toBeUndefined()
    expect(request).toHaveBeenCalledWith(
      '/auth/register',
      {
        email: 'member@example.com',
        password: 'password-at-least-12',
        organization_name: 'Gatherly Group',
      },
      { headers: scopedRequestHeaders('tenant') },
    )
  })

  it('uses platform login and logout endpoints with platform scope', async () => {
    const response = {
      data: {
        status: true,
        data: { access_token: 'platform-access-token', user: { platform_user_id: 'admin-1' } },
      },
    } as AxiosResponse
    const request = vi.spyOn(apiClient, 'post').mockResolvedValue(response)

    await loginPlatform('admin@example.com', 'password')
    expect(request).toHaveBeenCalledWith('/platform/login', {
      email: 'admin@example.com',
      password: 'password',
    }, { headers: scopedRequestHeaders('platform') })

    request.mockResolvedValueOnce({ data: { status: true } } as AxiosResponse)
    await logout('platform')
    expect(request).toHaveBeenLastCalledWith('/platform/logout', undefined, {
      headers: scopedRequestHeaders('platform'),
    })
  })

  it('loads current profiles through the matching auth scope', async () => {
    const request = vi.spyOn(apiClient, 'get').mockResolvedValue({
      data: { status: true, data: { user: { email: 'tenant@example.com' } } },
    } as AxiosResponse)
    await getTenantProfile()
    expect(request).toHaveBeenLastCalledWith('/auth/me', {
      headers: scopedRequestHeaders('tenant'),
    })

    request.mockResolvedValueOnce({
      data: { status: true, data: { platform_user_id: 'platform-user' } },
    } as AxiosResponse)
    await getPlatformProfile()
    expect(request).toHaveBeenLastCalledWith('/platform/me', {
      headers: scopedRequestHeaders('platform'),
    })
  })

  it('switches a tenant session role using the assignment identifier', async () => {
    const response = {
      data: {
        status: true,
        data: {
          active_assignment: { assignment_id: 42, role_key: 'secretary', scope_type: 'branch' },
          role: 'secretary',
          permissions: ['attendance.mark'],
          dashboard_key: 'administration',
          scope: { type: 'branch', id: 'branch-1' },
        },
      },
    } as AxiosResponse
    const request = vi.spyOn(apiClient, 'post').mockResolvedValue(response)

    await expect(switchTenantRole(42)).resolves.toMatchObject({
      role: 'secretary',
      permissions: ['attendance.mark'],
      active_assignment: { assignment_id: 42, role_key: 'secretary' },
    })
    expect(request).toHaveBeenCalledWith(
      '/auth/switch-role',
      { assignment_id: 42 },
      { headers: scopedRequestHeaders('tenant') },
    )
  })
})
