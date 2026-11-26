import { apiClient, scopedRequestHeaders } from '../../shared/api/api-client'
import { unwrapApiResponse } from '../../shared/api/api-response'

export interface OrganizationProfile {
  name: string
  organization_type: string
  denomination: string
  location: string
  contact_email: string
  contact_phone: string
  website: string
}

export interface TenantProfileResponse {
  user?: Record<string, unknown>
  organization?: Record<string, unknown>
  tenant?: Record<string, unknown>
  role?: string
  roles?: string[]
  subscription?: Record<string, unknown>
}

export interface BranchSettingsRecord {
  branch_id: string
  name: string
  slug: string
  address: string | null
  location: string | null
  status: string
  region_id?: string | null
  [key: string]: unknown
}

export interface NotificationRecord {
  id?: string
  notification_id?: string
  title?: string
  message?: string
  content?: string
  is_read?: boolean | number | string
  created_at?: string
  [key: string]: unknown
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function stringValue(value: unknown): string {
  if (typeof value === 'string') return value
  if (typeof value === 'number' || typeof value === 'boolean') return String(value)
  return ''
}

export async function getTenantSettingsProfile(): Promise<TenantProfileResponse> {
  const response = await apiClient.get('/auth/me', {
    headers: scopedRequestHeaders('tenant'),
  })
  const payload = unwrapApiResponse(response)
  if (!isRecord(payload)) {
    throw new Error('The API returned an invalid tenant profile payload.')
  }
  return payload as TenantProfileResponse
}

export async function saveOrganizationProfile(
  payload: OrganizationProfile,
  logoFile?: File,
): Promise<void> {
  const formData = new FormData()
  for (const [key, value] of Object.entries(payload)) {
    if (value !== undefined && value !== null) {
      formData.append(key, value)
    }
  }
  if (logoFile) {
    formData.append('logo', logoFile)
  }

  await apiClient.post('/onboarding/church', formData, {
    headers: scopedRequestHeaders('tenant'),
  })
}

export async function getBranchSettings(): Promise<BranchSettingsRecord[]> {
  const response = await apiClient.get('/branches', {
    headers: scopedRequestHeaders('tenant'),
    params: { status: 'all' },
  })
  const payload = unwrapApiResponse(response)
  if (!Array.isArray(payload)) {
    throw new Error('The API returned an invalid branch settings payload.')
  }
  return payload.filter((entry): entry is BranchSettingsRecord => isRecord(entry) && !!stringValue(entry.branch_id))
    .map((entry) => ({
      ...entry,
      name: stringValue(entry.name),
      slug: stringValue(entry.slug),
      address: typeof entry.address === 'string' ? entry.address : null,
      location: typeof entry.location === 'string' ? entry.location : null,
      status: stringValue(entry.status) || 'active',
    }))
}

export async function saveBranchSettings(
  branchId: string,
  payload: Partial<BranchSettingsRecord>,
): Promise<void> {
  await apiClient.post(`/branches/update/${encodeURIComponent(branchId)}`, {
    name: payload.name,
    slug: payload.slug,
    address: payload.address ?? null,
    location: payload.location ?? null,
    status: payload.status ?? 'active',
  }, {
    headers: scopedRequestHeaders('tenant'),
  })
}

export async function getTenantNotifications(): Promise<NotificationRecord[]> {
  const response = await apiClient.get('/notifications', {
    headers: scopedRequestHeaders('tenant'),
  })
  const payload = unwrapApiResponse(response)
  if (Array.isArray(payload)) {
    return payload.filter((entry): entry is NotificationRecord => isRecord(entry))
  }
  if (isRecord(payload) && Array.isArray(payload.notifications)) {
    return payload.notifications.filter((entry): entry is NotificationRecord => isRecord(entry))
  }
  throw new Error('The API returned an invalid notification payload.')
}

export function normalizeOrganizationProfile(source: Record<string, unknown> = {}): OrganizationProfile {
  return {
    name: stringValue(source.name),
    organization_type: stringValue(source.organization_type ?? source.ministry_type),
    denomination: stringValue(source.denomination),
    location: stringValue(source.location),
    contact_email: stringValue(source.contact_email),
    contact_phone: stringValue(source.contact_phone),
    website: stringValue(source.website),
  }
}
