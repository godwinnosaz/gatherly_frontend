import { apiClient, scopedRequestHeaders } from '../../shared/api/api-client'
import { unwrapApiResponse } from '../../shared/api/api-response'

export const PLATFORM_PAGE_SIZE = 50

export const PLATFORM_PERMISSION_CATALOG = [
  'platform.overview.read',
  'platform.organizations.read',
  'platform.organizations.suspend',
  'platform.organizations.reactivate',
  'platform.billing.read',
  'platform.entitlements.manage',
  'platform.admins.read',
  'platform.admins.manage',
  'platform.audit.read',
  'platform.diagnostics.read',
  'entitlements.enterprise.manage',
] as const

export type PlatformPermission = (typeof PLATFORM_PERMISSION_CATALOG)[number]
export type PlatformRole = 'platform_owner' | 'platform_admin'

export interface PlatformProfile {
  platform_user_id: string
  email: string
  first_name: string
  last_name: string
  role: PlatformRole
  status: string
  permissions: string[]
}

export interface PlatformAdminRecord {
  platform_user_id: string
  email: string
  first_name: string
  last_name: string
  role: PlatformRole
  status: string
  created_at: string
  updated_at: string
  permissions: string[]
}

export interface PlatformAuditRecord {
  audit_id: string
  actor_id: string
  actor_role: string
  action: string
  resource_type: string
  resource_id: string | null
  target_tenant_id: string | null
  outcome: 'success' | 'denied' | 'failed'
  created_at: string
}

export interface PlatformAdminInput {
  email: string
  password: string
  first_name: string
  last_name: string
  role: PlatformRole
}

export interface PlatformAdminCreated {
  platform_user_id: string
  email: string
  first_name: string
  last_name: string
  role: PlatformRole
  status: string
}

export interface PlatformAuditFilters {
  actor_id: string
  action: string
  target_tenant_id: string
  outcome: '' | 'success' | 'denied' | 'failed'
}

export interface EnterpriseEntitlementInput {
  tenant_id: string
  custom_additional_branch_limit: number
  custom_member_limit?: number
  notes?: string
}

export interface EnterpriseEntitlementResult {
  tenant_id: string
  plan_name: string
  subscription_status: string
  effective_additional_branches: number
}

export const platformProfileQueryKey = (platformUserId: string) =>
  ['platform-admin', platformUserId, 'profile'] as const

export const platformAdminsQueryKey = (platformUserId: string) =>
  ['platform-admin', platformUserId, 'admins'] as const

export const platformAuditQueryKey = (platformUserId: string) =>
  ['platform-admin', platformUserId, 'audit-logs'] as const

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function requiredString(
  record: Record<string, unknown>,
  key: string,
  label: string,
): string {
  const value = record[key]
  if (typeof value !== 'string' || value.trim() === '') {
    throw new Error(`The API returned an invalid ${label}.`)
  }
  return value
}

function nullableString(
  record: Record<string, unknown>,
  key: string,
  label: string,
): string | null {
  const value = record[key]
  if (value === null || value === undefined || value === '') return null
  if (typeof value !== 'string') {
    throw new Error(`The API returned an invalid ${label}.`)
  }
  return value
}

function requiredRole(record: Record<string, unknown>, label: string): PlatformRole {
  const role = record.role
  if (role !== 'platform_owner' && role !== 'platform_admin') {
    throw new Error(`The API returned an invalid ${label}.`)
  }
  return role
}

function permissionList(value: unknown, label: string): string[] {
  if (!Array.isArray(value) || value.some((permission) => typeof permission !== 'string')) {
    throw new Error(`The API returned an invalid ${label}.`)
  }
  return value
}

function parsePlatformProfile(value: unknown): PlatformProfile {
  if (!isRecord(value)) throw new Error('The API returned an invalid platform profile.')
  return {
    platform_user_id: requiredString(value, 'platform_user_id', 'platform user ID'),
    email: requiredString(value, 'email', 'platform email'),
    first_name: requiredString(value, 'first_name', 'platform first name'),
    last_name: requiredString(value, 'last_name', 'platform last name'),
    role: requiredRole(value, 'platform role'),
    status: requiredString(value, 'status', 'platform account status'),
    permissions: permissionList(value.permissions, 'platform permissions'),
  }
}

function parsePlatformAdmin(value: unknown): PlatformAdminRecord {
  if (!isRecord(value)) throw new Error('The API returned an invalid platform administrator record.')
  return {
    platform_user_id: requiredString(value, 'platform_user_id', 'platform user ID'),
    email: requiredString(value, 'email', 'platform administrator email'),
    first_name: requiredString(value, 'first_name', 'platform administrator first name'),
    last_name: requiredString(value, 'last_name', 'platform administrator last name'),
    role: requiredRole(value, 'platform administrator role'),
    status: requiredString(value, 'status', 'platform administrator status'),
    created_at: requiredString(value, 'created_at', 'platform administrator creation time'),
    updated_at: requiredString(value, 'updated_at', 'platform administrator update time'),
    permissions: permissionList(value.permissions, 'platform administrator permissions'),
  }
}

function parsePlatformAuditRecord(value: unknown): PlatformAuditRecord {
  if (!isRecord(value)) throw new Error('The API returned an invalid platform audit record.')
  const outcome = value.outcome
  if (outcome !== 'success' && outcome !== 'denied' && outcome !== 'failed') {
    throw new Error('The API returned an invalid platform audit outcome.')
  }
  return {
    audit_id: requiredString(value, 'audit_id', 'platform audit ID'),
    actor_id: requiredString(value, 'actor_id', 'platform audit actor ID'),
    actor_role: requiredString(value, 'actor_role', 'platform audit actor role'),
    action: requiredString(value, 'action', 'platform audit action'),
    resource_type: requiredString(value, 'resource_type', 'platform audit resource type'),
    resource_id: nullableString(value, 'resource_id', 'platform audit resource ID'),
    target_tenant_id: nullableString(value, 'target_tenant_id', 'platform audit tenant ID'),
    outcome,
    created_at: requiredString(value, 'created_at', 'platform audit timestamp'),
  }
}

function requireArray(value: unknown, label: string): unknown[] {
  if (!Array.isArray(value)) throw new Error(`The API returned an invalid ${label}.`)
  return value
}

export function isPlatformPermission(value: string): value is PlatformPermission {
  return (PLATFORM_PERMISSION_CATALOG as readonly string[]).includes(value)
}

export function effectivePlatformPermissions(profile: PlatformProfile): PlatformPermission[] {
  if (profile.role === 'platform_owner') return [...PLATFORM_PERMISSION_CATALOG]
  return profile.permissions.filter(isPlatformPermission)
}

export function hasPlatformPermission(
  profile: PlatformProfile,
  permission: PlatformPermission,
): boolean {
  const permissions = effectivePlatformPermissions(profile)
  if (permissions.includes(permission)) return true
  return permission === 'platform.entitlements.manage'
    ? permissions.includes('entitlements.enterprise.manage')
    : permission === 'entitlements.enterprise.manage'
      ? permissions.includes('platform.entitlements.manage')
      : false
}

export async function getPlatformProfile(): Promise<PlatformProfile> {
  const response = await apiClient.get('/platform/me', {
    headers: scopedRequestHeaders('platform'),
  })
  return parsePlatformProfile(unwrapApiResponse(response))
}

export async function getPlatformAdmins({
  limit = PLATFORM_PAGE_SIZE,
  offset = 0,
}: {
  limit?: number
  offset?: number
} = {}): Promise<PlatformAdminRecord[]> {
  const response = await apiClient.get('/platform/admins', {
    headers: scopedRequestHeaders('platform'),
    params: { limit, offset },
  })
  return requireArray(unwrapApiResponse(response), 'platform administrator list')
    .map(parsePlatformAdmin)
}

export async function createPlatformAdmin(
  payload: PlatformAdminInput,
): Promise<PlatformAdminCreated> {
  const response = await apiClient.post('/platform/create-admin', payload, {
    headers: scopedRequestHeaders('platform'),
  })
  const value = unwrapApiResponse(response)
  if (!isRecord(value)) throw new Error('The API returned an invalid platform administrator response.')
  return {
    platform_user_id: requiredString(value, 'platform_user_id', 'created platform user ID'),
    email: requiredString(value, 'email', 'created platform administrator email'),
    first_name: requiredString(value, 'first_name', 'created platform administrator first name'),
    last_name: requiredString(value, 'last_name', 'created platform administrator last name'),
    role: requiredRole(value, 'created platform administrator role'),
    status: requiredString(value, 'status', 'created platform administrator status'),
  }
}

async function changePlatformPermission(
  endpoint: '/platform/assign-permission' | '/platform/revoke-permission',
  targetUserId: string,
  permission: PlatformPermission,
): Promise<void> {
  const response = await apiClient.post(endpoint, {
    target_user_id: targetUserId,
    permission,
  }, {
    headers: scopedRequestHeaders('platform'),
  })
  const result = unwrapApiResponse(response)
  if (
    !isRecord(result)
    || result.platform_user_id !== targetUserId
    || !Array.isArray(result.all_permissions)
    || result.all_permissions.some((entry) => typeof entry !== 'string')
  ) {
    throw new Error('The API returned an invalid platform permission update response.')
  }
}

export function grantPlatformPermission(
  targetUserId: string,
  permission: PlatformPermission,
): Promise<void> {
  return changePlatformPermission('/platform/assign-permission', targetUserId, permission)
}

export function revokePlatformPermission(
  targetUserId: string,
  permission: PlatformPermission,
): Promise<void> {
  return changePlatformPermission('/platform/revoke-permission', targetUserId, permission)
}

export async function getPlatformAuditLogs({
  limit = PLATFORM_PAGE_SIZE,
  offset = 0,
  filters,
}: {
  limit?: number
  offset?: number
  filters?: PlatformAuditFilters
} = {}): Promise<PlatformAuditRecord[]> {
  const params: Record<string, string | number> = { limit, offset }
  if (filters?.actor_id.trim()) params.actor_id = filters.actor_id.trim()
  if (filters?.action.trim()) params.action = filters.action.trim()
  if (filters?.target_tenant_id.trim()) params.target_tenant_id = filters.target_tenant_id.trim()
  if (filters?.outcome) params.outcome = filters.outcome

  const response = await apiClient.get('/platform/audit-logs', {
    headers: scopedRequestHeaders('platform'),
    params,
  })
  return requireArray(unwrapApiResponse(response), 'platform audit log list')
    .map(parsePlatformAuditRecord)
}

export async function setEnterpriseEntitlement(
  payload: EnterpriseEntitlementInput,
): Promise<EnterpriseEntitlementResult> {
  const response = await apiClient.post('/billing/setEnterpriseEntitlement', payload, {
    headers: scopedRequestHeaders('platform'),
  })
  const value = unwrapApiResponse(response)
  if (!isRecord(value) || value.tenant_id !== payload.tenant_id || value.is_custom_enterprise !== true) {
    throw new Error('The API returned an invalid enterprise entitlement response.')
  }
  const branches = value.effective_additional_branches
  if (typeof branches !== 'number' || !Number.isFinite(branches)) {
    throw new Error('The API returned an invalid enterprise branch allowance.')
  }
  return {
    tenant_id: requiredString(value, 'tenant_id', 'enterprise entitlement tenant ID'),
    plan_name: requiredString(value, 'plan_name', 'enterprise entitlement plan name'),
    subscription_status: requiredString(value, 'subscription_status', 'enterprise entitlement subscription status'),
    effective_additional_branches: branches,
  }
}
