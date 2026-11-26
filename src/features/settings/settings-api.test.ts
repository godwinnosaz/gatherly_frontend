import type { AxiosResponse } from 'axios'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { apiClient, scopedRequestHeaders } from '../../shared/api/api-client'
import {
  getBranchSettings,
  getTenantNotifications,
  getTenantSettingsProfile,
  normalizeOrganizationProfile,
  saveBranchSettings,
  saveOrganizationProfile,
} from './settings-api'

afterEach(() => {
  vi.restoreAllMocks()
})

describe('settings API contracts', () => {
  it('reads the signed-in tenant profile and normalizes organization fields from the auth response', async () => {
    const request = vi.spyOn(apiClient, 'get').mockResolvedValue({
      data: {
        status: true,
        data: {
          user: { user_id: 'user-1', email: 'leader@example.test', role: 'super_admin' },
          organization: {
            name: 'Gatherly Fellowship',
            organization_type: 'church',
            denomination: 'Pentecostal',
            location: 'Lagos',
            contact_email: 'hello@gatherly.test',
            contact_phone: '+2348000000000',
            website: 'https://gatherly.test',
          },
        },
      },
    } as AxiosResponse)

    await expect(getTenantSettingsProfile()).resolves.toMatchObject({
      user: { role: 'super_admin' },
      organization: { name: 'Gatherly Fellowship' },
    })

    expect(normalizeOrganizationProfile((await getTenantSettingsProfile()).organization ?? {})).toMatchObject({
      name: 'Gatherly Fellowship',
      organization_type: 'church',
      contact_email: 'hello@gatherly.test',
    })
    expect(request).toHaveBeenCalledWith('/auth/me', { headers: scopedRequestHeaders('tenant') })
  })

  it('posts only organization fields and optional logo files to the onboarding church endpoint', async () => {
    const request = vi.spyOn(apiClient, 'post').mockResolvedValue({
      data: { status: true, data: null },
    } as AxiosResponse)

    await saveOrganizationProfile({
      name: 'Gatherly Fellowship',
      organization_type: 'church',
      denomination: 'Pentecostal',
      location: 'Lagos',
      contact_email: 'hello@gatherly.test',
      contact_phone: '+2348000000000',
      website: 'https://gatherly.test',
    }, new File(['logo'], 'logo.png', { type: 'image/png' }))

    expect(request).toHaveBeenCalledTimes(1)
    const firstCall = request.mock.calls[0]
    expect(firstCall).toBeDefined()
    if (!firstCall) {
      throw new Error('Expected a branch update call to be made.')
    }
    expect(firstCall[0]).toBe('/onboarding/church')
    expect(firstCall[1]).toBeInstanceOf(FormData)
    expect((firstCall[1] as FormData).get('name')).toBe('Gatherly Fellowship')
    expect((firstCall[1] as FormData).get('logo')).toBeInstanceOf(File)
    expect(firstCall[2]).toMatchObject({ headers: scopedRequestHeaders('tenant') })
  })

  it('reads branch settings and persists the selected branch update using the verified route', async () => {
    const getRequest = vi.spyOn(apiClient, 'get').mockResolvedValue({
      data: {
        status: true,
        data: [{
          branch_id: 'branch-1',
          name: 'Main Campus',
          slug: 'main-campus',
          address: '12 Lagos Road',
          location: 'Lagos',
          status: 'active',
        }],
      },
    } as AxiosResponse)
    const postRequest = vi.spyOn(apiClient, 'post').mockResolvedValue({
      data: { status: true, data: null },
    } as AxiosResponse)

    await expect(getBranchSettings()).resolves.toMatchObject([
      { branch_id: 'branch-1', name: 'Main Campus', slug: 'main-campus' },
    ])
    await saveBranchSettings('branch-1', {
      name: 'Main Campus',
      slug: 'main-campus',
      address: '12 Lagos Road',
      location: 'Lagos',
      status: 'active',
    })

    expect(getRequest).toHaveBeenCalledWith('/branches', {
      headers: scopedRequestHeaders('tenant'),
      params: { status: 'all' },
    })
    expect(postRequest).toHaveBeenCalledWith('/branches/update/branch-1', {
      name: 'Main Campus',
      slug: 'main-campus',
      address: '12 Lagos Road',
      location: 'Lagos',
      status: 'active',
    }, {
      headers: scopedRequestHeaders('tenant'),
    })
  })

  it('keeps notification reads backed by the authenticated notifications endpoint', async () => {
    vi.spyOn(apiClient, 'get').mockResolvedValue({
      data: {
        status: true,
        data: [{
          notification_id: 'notification-1',
          title: 'New member assigned',
          message: 'A new member was assigned to your branch.',
          is_read: false,
        }],
      },
    } as AxiosResponse)

    await expect(getTenantNotifications()).resolves.toMatchObject([
      {
        notification_id: 'notification-1',
        title: 'New member assigned',
      },
    ])
  })
})
