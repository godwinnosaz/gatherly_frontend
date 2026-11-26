import { apiClient, scopedRequestHeaders } from '../../shared/api/api-client'
import { unwrapApiResponse } from '../../shared/api/api-response'

export const onboardingStatusQueryKey = ['tenant-onboarding-status'] as const

export interface OnboardingStatus {
  onboardingStep: number
  completed: boolean
}

export interface OrganizationDetails {
  name: string
  organization_type: string
  denomination: string
  location: string
  contact_email: string
  contact_phone: string
  website: string
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function parseOnboardingStatus(value: unknown): OnboardingStatus {
  if (!isRecord(value)) {
    throw new Error('The API returned an invalid onboarding status.')
  }

  const rawStep = value.onboarding_step
  const onboardingStep =
    typeof rawStep === 'number' ? rawStep : typeof rawStep === 'string' ? Number(rawStep) : NaN
  const rawCompleted = value.onboarding_completed

  if (
    !Number.isInteger(onboardingStep) ||
    onboardingStep < 1 ||
    ![true, false, 0, 1, '0', '1'].includes(rawCompleted as boolean | number | string)
  ) {
    throw new Error('The API returned an invalid onboarding status.')
  }

  return {
    onboardingStep,
    completed: rawCompleted === true || rawCompleted === 1 || rawCompleted === '1',
  }
}

export async function getOnboardingStatus(): Promise<OnboardingStatus> {
  const response = await apiClient.get('/onboarding/status', {
    headers: scopedRequestHeaders('tenant'),
  })
  return parseOnboardingStatus(unwrapApiResponse(response))
}

export async function updateOrganizationDetails(details: OrganizationDetails): Promise<void> {
  const response = await apiClient.post('/onboarding/church', details, {
    headers: scopedRequestHeaders('tenant'),
  })
  unwrapApiResponse(response)
}

export async function initializeDepartments(departments: string[]): Promise<void> {
  const response = await apiClient.post(
    '/onboarding/departments',
    { departments },
    { headers: scopedRequestHeaders('tenant') },
  )
  unwrapApiResponse(response)
}

export async function completeOnboarding(): Promise<void> {
  const response = await apiClient.post('/onboarding/complete', undefined, {
    headers: scopedRequestHeaders('tenant'),
  })
  unwrapApiResponse(response)
}
