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
  'platform.support.read',
  'platform.support.manage',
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

export interface PlatformOverview {
  organizations: {
    total_organizations: number
    active_organizations: number
    trial_organizations: number
    suspended_organizations: number
    completed_onboarding: number
    incomplete_onboarding: number
  }
  members: { total_members: number; active_members: number }
  branches: { total_branches: number; active_branches: number }
  subscriptions: {
    total_subscriptions: number
    active_subscriptions: number
    trial_subscriptions: number
    past_due_subscriptions: number
    expired_subscriptions: number
    cancelled_subscriptions: number
  }
  payments: { successful_payments: number; successful_payment_value: number }
  estimated_monthly_recurring_revenue: number
  currency: string
  generated_at: string
}

export interface PlatformOrganization {
  tenant_id: string
  name: string
  slug: string
  status: string
  ministry_type: string | null
  denomination: string | null
  location: string | null
  contact_email: string | null
  contact_phone: string | null
  website: string | null
  plan_key: string | null
  plan_name: string | null
  subscription_status: string | null
  billing_frequency: string | null
  trial_ends_at: string | null
  current_period_ends_at: string | null
  user_count: number
  member_count: number
  branch_count: number
  parent_tenant_id: string | null
  owner_name?: string | null
  owner_email?: string | null
  onboarding_step: number
  onboarding_completed: number | boolean
  created_at: string
  updated_at: string
}

export interface PlatformOrganizationDirectory {
  items: PlatformOrganization[]
  pagination: { total: number; limit: number; offset: number; has_more: boolean }
}

export async function getPlatformOverview(): Promise<PlatformOverview> {
  const response = await apiClient.get('/platform/overview', {
    headers: scopedRequestHeaders('platform'),
  })
  const value = unwrapApiResponse(response)
  if (!isRecord(value) || !isRecord(value.organizations) || !isRecord(value.members)
    || !isRecord(value.branches) || !isRecord(value.subscriptions) || !isRecord(value.payments)) {
    throw new Error('The API returned an invalid platform overview.')
  }
  return value as unknown as PlatformOverview
}

export async function getPlatformOrganizations({
  limit = 25,
  offset = 0,
  search = '',
  status = '',
}: {
  limit?: number
  offset?: number
  search?: string
  status?: string
} = {}): Promise<PlatformOrganizationDirectory> {
  const response = await apiClient.get('/platform/organizations', {
    headers: scopedRequestHeaders('platform'),
    params: { limit, offset, search, status },
  })
  const value = unwrapApiResponse(response)
  if (!isRecord(value) || !Array.isArray(value.items) || !isRecord(value.pagination)) {
    throw new Error('The API returned an invalid organization directory.')
  }
  return value as unknown as PlatformOrganizationDirectory
}

export async function getPlatformOrganization(tenantId: string): Promise<Record<string, unknown>> {
  const response = await apiClient.get(`/platform/organization/${encodeURIComponent(tenantId)}`, {
    headers: scopedRequestHeaders('platform'),
  })
  const value = unwrapApiResponse(response)
  if (!isRecord(value)) throw new Error('The API returned an invalid organization profile.')
  return value
}

export type PlatformTicketStatus = 'open' | 'in_progress' | 'waiting_customer' | 'resolved' | 'closed'
export type PlatformTicketPriority = 'low' | 'normal' | 'high' | 'urgent'

export interface PlatformSupportTicketSummary {
  ticket_id: string
  tenant_id: string
  organisation_name: string | null
  subject: string
  category: string
  priority: PlatformTicketPriority
  status: PlatformTicketStatus
  assigned_platform_user_id: string | null
  assignee_name: string | null
  last_message_at: string | null
  created_at: string
  updated_at: string
  public_message_count: number
}

export interface PlatformSupportMessage {
  message_id: string
  author_type: 'tenant' | 'platform'
  author_id: string
  body: string
  is_internal: number | boolean
  created_at: string
}

export interface PlatformSupportTicket extends PlatformSupportTicketSummary {
  contact_email: string | null
  contact_phone: string | null
  messages: PlatformSupportMessage[]
}

export interface PlatformSupportTicketPage {
  items: PlatformSupportTicketSummary[]
  pagination: { limit: number; offset: number; has_more: boolean }
}

export interface PlatformSupportTicketUpdate {
  status?: PlatformTicketStatus
  priority?: PlatformTicketPriority
  assigned_platform_user_id?: string
  message?: string
  is_internal?: boolean
}

export async function changePlatformOrganizationStatus(
  tenantId: string,
  action: 'suspend-organization' | 'reactivate-organization',
  reason: string,
): Promise<{ tenant_id: string; status: string }> {
  const response = await apiClient.post(
    `/platform/${action}/${encodeURIComponent(tenantId)}`,
    { confirm: true, reason },
    { headers: scopedRequestHeaders('platform') },
  )
  const value = unwrapApiResponse(response)
  if (!isRecord(value) || value.tenant_id !== tenantId || typeof value.status !== 'string') {
    throw new Error('The API returned an invalid organisation status response.')
  }
  return { tenant_id: tenantId, status: value.status }
}

export interface PlatformBillingAnalytics {
  summary: {
    total_transactions: number
    successful_transactions: number
    pending_transactions: number
    failed_transactions: number
    cancelled_transactions: number
    lifetime_successful_revenue: number
    trailing_12_month_revenue: number
  }
  monthly_revenue: Array<{ month: string; transactions: number; revenue: number }>
  plans: Array<{
    plan_key: string
    plan_name: string
    organisations: number
    active_subscriptions: number
    trial_subscriptions: number
    past_due_subscriptions: number
    estimated_monthly_recurring_revenue: number
  }>
  currency: string
  generated_at: string
  revenue_basis: string
}

export async function getPlatformBillingAnalytics(): Promise<PlatformBillingAnalytics> {
  const response = await apiClient.get('/platform/billing-analytics', {
    headers: scopedRequestHeaders('platform'),
  })
  const value = unwrapApiResponse(response)
  if (!isRecord(value) || !isRecord(value.summary) || !Array.isArray(value.monthly_revenue) || !Array.isArray(value.plans)) {
    throw new Error('The API returned invalid billing analytics.')
  }
  return value as unknown as PlatformBillingAnalytics
}

export interface PlatformDiagnosticCheck {
  status: 'healthy' | 'degraded' | 'unhealthy'
  detail?: string
  php_version?: string
  environment?: string
  timezone?: string
  tables?: Record<string, boolean>
  missing_tables?: string[]
}

export interface PlatformDiagnostics {
  overall_status: 'healthy' | 'degraded' | 'unhealthy'
  checks: {
    api: PlatformDiagnosticCheck
    database: PlatformDiagnosticCheck
    schema: PlatformDiagnosticCheck
    runtime: PlatformDiagnosticCheck
  }
  generated_at: string
}

export async function getPlatformDiagnostics(): Promise<PlatformDiagnostics> {
  const response = await apiClient.get('/platform/diagnostics', {
    headers: scopedRequestHeaders('platform'),
  })
  const value = unwrapApiResponse(response)
  if (!isRecord(value) || !isRecord(value.checks)) throw new Error('The API returned invalid diagnostics.')
  return value as unknown as PlatformDiagnostics
}

export async function getPlatformSupportTickets({
  limit = PLATFORM_PAGE_SIZE,
  offset = 0,
  status = '',
}: { limit?: number; offset?: number; status?: string } = {}): Promise<PlatformSupportTicketPage> {
  const response = await apiClient.get('/platform/support-tickets', {
    headers: scopedRequestHeaders('platform'),
    params: { limit, offset, status },
  })
  const value = unwrapApiResponse(response)
  if (!isRecord(value) || !Array.isArray(value.items) || !isRecord(value.pagination)) {
    throw new Error('The API returned an invalid support ticket list.')
  }
  return value as unknown as PlatformSupportTicketPage
}

export async function getPlatformSupportTicket(ticketId: string): Promise<PlatformSupportTicket> {
  const response = await apiClient.get(`/platform/support-ticket/${encodeURIComponent(ticketId)}`, {
    headers: scopedRequestHeaders('platform'),
  })
  const value = unwrapApiResponse(response)
  if (!isRecord(value) || !Array.isArray(value.messages)) throw new Error('The API returned an invalid support ticket.')
  return value as unknown as PlatformSupportTicket
}

export async function updatePlatformSupportTicket(
  ticketId: string,
  payload: PlatformSupportTicketUpdate,
): Promise<void> {
  const response = await apiClient.post(`/platform/update-support-ticket/${encodeURIComponent(ticketId)}`, payload, {
    headers: scopedRequestHeaders('platform'),
  })
  const value = unwrapApiResponse(response)
  if (!isRecord(value) || value.ticket_id !== ticketId) throw new Error('The API returned an invalid support ticket update.')
}
