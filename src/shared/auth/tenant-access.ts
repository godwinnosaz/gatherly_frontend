export type TenantUser = Record<string, unknown> | null

export function tenantPermissions(user: TenantUser): string[] {
  return Array.isArray(user?.permissions)
    ? user.permissions.filter((permission): permission is string => typeof permission === 'string')
    : []
}

export function hasTenantPermission(user: TenantUser, permission: string): boolean {
  return tenantPermissions(user).includes(permission)
}

export function hasAnyTenantPermission(user: TenantUser, ...permissions: string[]): boolean {
  const granted = new Set(tenantPermissions(user))
  return permissions.some((permission) => granted.has(permission))
}

export function tenantAssignmentScope(user: TenantUser): { type: string; id: string } {
  const assignment = user?.active_assignment
  if (assignment === null || typeof assignment !== 'object') return { type: '', id: '' }
  const value = assignment as Record<string, unknown>
  return {
    type: typeof value.scope_type === 'string' ? value.scope_type : '',
    id: typeof value.scope_id === 'string' ? value.scope_id : '',
  }
}

export function isOrganizationWideTenantUser(user: TenantUser): boolean {
  return tenantAssignmentScope(user).type === 'tenant'
}
