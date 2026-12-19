import { apiClient, scopedRequestHeaders } from '../../shared/api/api-client'
import { unwrapApiResponse } from '../../shared/api/api-response'

export interface TenantRole {
  role_id: number
  role_key: string
  name: string
  description: string | null
  dashboard_key: string
  is_system: number | boolean
  is_active: number | boolean
  assigned_users: number
  permissions: string[]
}

export interface TenantPermission {
  permission_key: string
  resource: string
  action: string
  description: string
}

export interface TenantRoleAssignment {
  assignment_id: number
  user_id: string
  email: string
  user_name: string | null
  role_id: number
  role_key: string
  role_name: string
  scope_type: string
  scope_id: string
  scope_name: string | null
  assigned_at: string
}

export interface TenantRoleCatalog {
  roles: TenantRole[]
  permissions: TenantPermission[]
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function requireRoleCatalog(value: unknown): TenantRoleCatalog {
  if (!isRecord(value) || !Array.isArray(value.roles) || !Array.isArray(value.permissions)) {
    throw new Error('The API returned an invalid organization role catalogue.')
  }
  return value as unknown as TenantRoleCatalog
}

export async function getTenantRoleCatalog(): Promise<TenantRoleCatalog> {
  const response = await apiClient.get('/roles', { headers: scopedRequestHeaders('tenant') })
  return requireRoleCatalog(unwrapApiResponse(response))
}

export async function getTenantRoleAssignments(): Promise<TenantRoleAssignment[]> {
  const response = await apiClient.get('/roles/assignments', { headers: scopedRequestHeaders('tenant') })
  const data = unwrapApiResponse(response)
  if (!isRecord(data) || !Array.isArray(data.assignments)) {
    throw new Error('The API returned an invalid role assignment list.')
  }
  return data.assignments as TenantRoleAssignment[]
}

export async function createTenantRole(payload: {
  name: string
  description: string
  dashboard_key: string
  permissions: string[]
}): Promise<number> {
  const response = await apiClient.post('/roles/create', payload, {
    headers: scopedRequestHeaders('tenant'),
  })
  const data = unwrapApiResponse(response)
  if (!isRecord(data) || typeof data.role_id !== 'number') {
    throw new Error('The API did not return the new role identifier.')
  }
  return data.role_id
}

export async function updateTenantRolePermissions(roleId: number, permissions: string[]): Promise<void> {
  await apiClient.post('/roles/permissions', { role_id: roleId, permissions }, {
    headers: scopedRequestHeaders('tenant'),
  })
}

export async function inviteTenantRole(payload: {
  email: string
  role_id: number
  scope_type: 'tenant' | 'branch' | 'region'
  scope_id: string
  first_name?: string
}): Promise<Record<string, unknown>> {
  const response = await apiClient.post('/roles/invite', payload, {
    headers: scopedRequestHeaders('tenant'),
  })
  const data = unwrapApiResponse(response)
  if (!isRecord(data)) {
    throw new Error('The API returned an invalid role invitation response.')
  }
  return data
}

export async function revokeTenantRole(targetUserId: string, assignmentId: number): Promise<void> {
  await apiClient.post('/roles/remove', {
    target_user_id: targetUserId,
    assignment_id: assignmentId,
  }, {
    headers: scopedRequestHeaders('tenant'),
  })
}
