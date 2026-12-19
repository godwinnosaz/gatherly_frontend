import { apiClient, scopedRequestHeaders } from '../../shared/api/api-client'
import { unwrapApiResponse } from '../../shared/api/api-response'

export interface AuthResult {
  accessToken: string
  user: Record<string, unknown>
}

interface AuthResponseData {
  access_token?: unknown
  token?: unknown
  user?: unknown
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function requireAuthResult(value: unknown): AuthResult {
  if (!isRecord(value)) {
    throw new Error('The API returned an invalid authentication response.')
  }
  const data = value as AuthResponseData
  const accessToken =
    typeof data.access_token === 'string'
      ? data.access_token
      : typeof data.token === 'string'
        ? data.token
        : null
  if (!accessToken || !isRecord(data.user)) {
    throw new Error('The API response did not include a session and user profile.')
  }
  return { accessToken, user: data.user }
}

async function authenticate(
  scope: 'tenant' | 'platform',
  path: string,
  body: Record<string, string>,
): Promise<AuthResult> {
  const response = await apiClient.post(path, body, {
    headers: scopedRequestHeaders(scope),
  })
  return requireAuthResult(unwrapApiResponse(response))
}

export function loginTenant(email: string, password: string): Promise<AuthResult> {
  return authenticate('tenant', '/auth/login', { email, password })
}

export async function registerTenant(
  email: string,
  password: string,
  organizationName: string,
): Promise<void> {
  const response = await apiClient.post('/auth/register', {
    email,
    password,
    organization_name: organizationName,
  }, {
    headers: scopedRequestHeaders('tenant'),
  })
  const data = unwrapApiResponse(response)
  if (!isRecord(data) || data.next_step !== 'login') {
    throw new Error('The API returned an invalid registration acknowledgement.')
  }
}

export function loginPlatform(email: string, password: string): Promise<AuthResult> {
  return authenticate('platform', '/platform/login', { email, password })
}

export async function getTenantProfile(): Promise<unknown> {
  const response = await apiClient.get('/auth/me', {
    headers: scopedRequestHeaders('tenant'),
  })
  return unwrapApiResponse(response)
}

export async function getPlatformProfile(): Promise<unknown> {
  const response = await apiClient.get('/platform/me', {
    headers: scopedRequestHeaders('platform'),
  })
  return unwrapApiResponse(response)
}

export async function logout(scope: 'tenant' | 'platform'): Promise<void> {
  const path = scope === 'tenant' ? '/auth/logout' : '/platform/logout'
  await apiClient.post(path, undefined, {
    headers: scopedRequestHeaders(scope),
  })
}

export interface RoleSwitchResult {
  active_assignment: Record<string, unknown>
  role: string
  permissions: string[]
  dashboard_key: string
  scope: { type: string; id: string }
}

export async function switchTenantRole(assignmentId: number): Promise<RoleSwitchResult> {
  const response = await apiClient.post(
    '/auth/switch-role',
    { assignment_id: assignmentId },
    { headers: scopedRequestHeaders('tenant') },
  )
  const data = unwrapApiResponse(response)
  if (
    !isRecord(data) ||
    !isRecord(data.active_assignment) ||
    typeof data.role !== 'string' ||
    !Array.isArray(data.permissions) ||
    !data.permissions.every((permission) => typeof permission === 'string')
  ) {
    throw new Error('The API returned an invalid role-switch response.')
  }
  return data as unknown as RoleSwitchResult
}
