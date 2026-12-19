const rolePermissions: Record<string, string[]> = {
  super_admin: [
    'roles.manage', 'members.view', 'members.create', 'members.update',
    'members.sms.send', 'members.email.send', 'members.email.view', 'members.mail.send',
    'members.sms.configure', 'members.followups.view', 'members.followups.create',
    'members.followups.update', 'members.followups.delete', 'members.followups.execute',
    'branches.view', 'branches.manage', 'branches.assign', 'branches.invite_admin',
    'events.view', 'events.create', 'events.checkin', 'attendance.view',
    'attendance.create', 'attendance.mark', 'finance.view', 'finance.transaction.create',
    'finance.account.manage', 'budget.create', 'budget.review', 'budget.approve',
    'billing.view', 'billing.manage', 'billing.network.manage', 'reports.view',
    'departments.view', 'departments.manage', 'regions.view', 'regions.manage',
    'regions.assign_supervisor', 'network.overview', 'coordinators.view', 'settings.manage',
    'organization.onboarding.manage',
  ],
  pastor: [
    'coordinators.view', 'network.overview', 'members.sms.send', 'members.email.send',
    'members.email.view', 'members.mail.send', 'members.followups.view',
    'members.followups.create', 'members.followups.update', 'members.followups.execute',
    'attendance.create', 'attendance.mark', 'events.create', 'finance.transaction.create',
    'finance.account.manage', 'budget.create', 'billing.view', 'regions.view',
    'regions.manage', 'regions.assign_supervisor', 'members.view', 'events.view',
    'attendance.view', 'finance.view', 'reports.view', 'branches.view', 'departments.view',
  ],
  fellowship_admin: [
    'organization.onboarding.manage', 'branches.manage', 'branches.assign', 'members.create',
    'members.update', 'members.sms.send', 'members.email.send', 'members.email.view',
    'members.mail.send', 'members.sms.configure', 'members.followups.view',
    'members.followups.create', 'members.followups.update', 'members.followups.delete',
    'members.followups.execute', 'attendance.create', 'attendance.mark', 'events.create',
    'events.checkin', 'finance.transaction.create', 'finance.account.manage', 'budget.create',
    'budget.review', 'approval.return', 'billing.view', 'billing.manage', 'members.view',
    'finance.view', 'branches.view',
  ],
  department_leader: [
    'members.sms.send', 'members.email.send', 'members.email.view', 'members.mail.send',
    'members.followups.view', 'members.followups.execute', 'attendance.create',
    'attendance.mark', 'events.checkin', 'budget.create', 'members.view', 'branches.view',
  ],
  president: [
    'attendance.create', 'attendance.mark', 'finance.account.manage', 'budget.create',
    'budget.approve', 'approval.return', 'members.view', 'finance.view', 'branches.view',
  ],
  secretary: [
    'attendance.create', 'attendance.mark', 'budget.create', 'budget.review',
    'approval.return', 'members.view', 'branches.view',
  ],
  finance_officer: [
    'finance.transaction.create', 'finance.account.manage', 'budget.create', 'finance.view',
  ],
  unit_head: ['budget.create'],
  fellowship_coordinator: [
    'tenants.create_fellowship', 'branches.assign', 'branches.invite_admin',
    'coordinators.view', 'network.overview', 'members.email.send', 'members.email.view',
    'members.mail.send', 'billing.view', 'billing.network.manage', 'regions.view', 'branches.view',
  ],
  regional_supervisor: [
    'regions.view', 'network.overview', 'branches.assign', 'members.create',
    'members.update', 'members.followups.view', 'members.view', 'branches.view',
  ],
  member: [],
}

export function createTenantTestUser(role: string, overrides: Record<string, unknown> = {}) {
  const tenantWide = role === 'super_admin' || role === 'pastor'
  return {
    role,
    permissions: [...(rolePermissions[role] ?? [])],
    active_assignment: {
      assignment_id: 1,
      role_key: role,
      role_name: role,
      scope_type: tenantWide ? 'tenant' : 'branch',
      scope_id: tenantWide ? '' : 'branch-1',
    },
    ...overrides,
  }
}
