import type { AxiosResponse } from 'axios'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { apiClient, scopedRequestHeaders } from '../../shared/api/api-client'
import {
  completeOnboarding,
  getOnboardingStatus,
  initializeDepartments,
  updateOrganizationDetails,
} from './onboarding-api'

describe('organization onboarding API contract', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('loads status through the tenant-scoped onboarding endpoint', async () => {
    const request = vi.spyOn(apiClient, 'get').mockResolvedValue({
      data: {
        status: true,
        data: { onboarding_step: '2', onboarding_completed: 0 },
      },
    } as AxiosResponse)

    await expect(getOnboardingStatus()).resolves.toEqual({
      onboardingStep: 2,
      completed: false,
    })
    expect(request).toHaveBeenCalledWith('/onboarding/status', {
      headers: scopedRequestHeaders('tenant'),
    })
  })

  it('sends organization, department, and completion requests with tenant scope', async () => {
    const request = vi.spyOn(apiClient, 'post').mockResolvedValue({
      data: { status: true, data: null },
    } as AxiosResponse)
    const details = {
      name: 'Gatherly Group',
      organization_type: 'Church',
      denomination: '',
      location: 'Lagos',
      contact_email: 'office@example.com',
      contact_phone: '',
      website: '',
    }

    await updateOrganizationDetails(details)
    await initializeDepartments(['Worship', 'Administration'])
    await completeOnboarding()

    expect(request).toHaveBeenNthCalledWith(1, '/onboarding/church', details, {
      headers: scopedRequestHeaders('tenant'),
    })
    expect(request).toHaveBeenNthCalledWith(
      2,
      '/onboarding/departments',
      { departments: ['Worship', 'Administration'] },
      { headers: scopedRequestHeaders('tenant') },
    )
    expect(request).toHaveBeenNthCalledWith(3, '/onboarding/complete', undefined, {
      headers: scopedRequestHeaders('tenant'),
    })
  })

  it('rejects malformed onboarding status instead of defaulting to incomplete', async () => {
    vi.spyOn(apiClient, 'get').mockResolvedValue({
      data: { status: true, data: { onboarding_step: 1 } },
    } as AxiosResponse)

    await expect(getOnboardingStatus()).rejects.toThrow(
      'The API returned an invalid onboarding status.',
    )
  })
})
