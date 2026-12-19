import {
  BarChart3,
  CalendarDays,
  ClipboardCheck,
  CreditCard,
  Heart,
  House,
  LifeBuoy,
  Menu,
  MessageSquare,
  Settings,
  ShieldCheck,
  UsersRound,
  Wallet,
  Building2,
  X,
} from 'lucide-react'
import { useState, type ChangeEvent } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Outlet } from 'react-router-dom'
import { switchTenantRole } from '../features/auth/auth-api'
import { useTenantAuth } from '../shared/auth/AuthProviders'
import { ThemeSwitcher } from '../shared/components/ThemeSwitcher'
import { AuthSessionActions } from '../shared/components/AuthSessionActions'
import { Sidebar } from '../shared/components/Sidebar'

const logoSrc = '/brand/gatherly-logo.png'

type RoleAssignment = Record<string, unknown> & {
  assignment_id: number
  role_key: string
  role_name?: string
  scope_type: string
  scope_id?: string
  scope_name?: string
}

const navigation = [
  { to: '/app', label: 'Dashboard', icon: <House aria-hidden="true" size={18} />, end: true, section: 'Workspace', permissions: [] },
  { to: '/app/members', label: 'Members', icon: <UsersRound aria-hidden="true" size={18} />, section: 'Community', permissions: ['members.view'] },
  { to: '/app/events', label: 'Events', icon: <CalendarDays aria-hidden="true" size={18} />, section: 'Community', permissions: ['events.view'] },
  { to: '/app/attendance', label: 'Attendance', icon: <ClipboardCheck aria-hidden="true" size={18} />, section: 'Community', permissions: ['attendance.view'] },
  { to: '/app/finance', label: 'Finance', icon: <Wallet aria-hidden="true" size={18} />, section: 'Operations', permissions: ['finance.view'] },
  { to: '/app/billing', label: 'Billing', icon: <CreditCard aria-hidden="true" size={18} />, section: 'Operations', permissions: ['billing.view', 'billing.manage'] },
  { to: '/app/engagement', label: 'Engagement', icon: <Heart aria-hidden="true" size={18} />, section: 'Engagement', permissions: ['members.followups.view', 'members.followups.create', 'members.followups.update', 'members.followups.execute'] },
  { to: '/app/communications', label: 'Communications', icon: <MessageSquare aria-hidden="true" size={18} />, section: 'Engagement', permissions: ['members.sms.send', 'members.email.send', 'members.mail.send', 'members.sms.configure'] },
  { to: '/app/reports', label: 'Reports and analytics', icon: <BarChart3 aria-hidden="true" size={18} />, section: 'Administration', permissions: ['reports.view'] },
  { to: '/app/structure/departments', label: 'Departments', icon: <Building2 aria-hidden="true" size={18} />, section: 'Administration', permissions: ['departments.view', 'departments.manage'] },
  { to: '/app/roles', label: 'Roles & permissions', icon: <ShieldCheck aria-hidden="true" size={18} />, section: 'Administration', permissions: ['roles.manage'] },
  { to: '/app/settings', label: 'Settings', icon: <Settings aria-hidden="true" size={18} />, section: 'Administration', permissions: ['settings.manage', 'billing.manage'] },
  { to: '/app/support', label: 'Help & support', icon: <LifeBuoy aria-hidden="true" size={18} />, section: 'Help', permissions: [] },
]

function isRoleAssignment(value: unknown): value is RoleAssignment {
  return value !== null && typeof value === 'object' &&
    typeof (value as RoleAssignment).assignment_id === 'number' &&
    typeof (value as RoleAssignment).role_key === 'string' &&
    typeof (value as RoleAssignment).scope_type === 'string'
}

function assignmentLabel(assignment: RoleAssignment): string {
  const roleName = typeof assignment.role_name === 'string' ? assignment.role_name : assignment.role_key
  const scopeName = typeof assignment.scope_name === 'string' && assignment.scope_name
    ? assignment.scope_name
    : assignment.scope_type === 'tenant'
      ? 'All branches'
      : assignment.scope_type === 'tenant_restricted'
        ? 'Organization workspace'
        : assignment.scope_type === 'branch'
          ? 'Branch access'
          : assignment.scope_type === 'region'
            ? 'Regional access'
            : 'Limited access'
  return `${roleName} · ${scopeName}`
}

function RoleSwitcher() {
  const { user, setUser } = useTenantAuth()
  const queryClient = useQueryClient()
  const [isSwitching, setIsSwitching] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const assignments = Array.isArray(user?.roles) ? user.roles.filter(isRoleAssignment) : []
  const active = isRoleAssignment(user?.active_assignment) ? user.active_assignment : null

  if (assignments.length < 2 || !user) return null

  async function handleChange(event: ChangeEvent<HTMLSelectElement>) {
    const assignmentId = Number(event.target.value)
    if (!Number.isInteger(assignmentId) || assignmentId < 1 || assignmentId === active?.assignment_id) return
    setIsSwitching(true)
    setError(null)
    try {
      const result = await switchTenantRole(assignmentId)
      setUser({
        ...user,
        role: result.role,
        active_assignment: result.active_assignment,
        permissions: result.permissions,
        dashboard_key: result.dashboard_key,
        scope: result.scope,
      })
      queryClient.clear()
    } catch (switchError) {
      setError(switchError instanceof Error ? switchError.message : 'Unable to switch workspace role.')
    } finally {
      setIsSwitching(false)
    }
  }

  return (
    <div className="role-switcher">
      <label className="role-switcher__label" htmlFor="active-role-assignment">Workspace role</label>
      <select
        aria-label="Switch workspace role"
        className="role-switcher__select"
        disabled={isSwitching}
        id="active-role-assignment"
        onChange={handleChange}
        value={active?.assignment_id ?? ''}
      >
        {assignments.map((assignment) => (
          <option key={assignment.assignment_id} value={assignment.assignment_id}>
            {assignmentLabel(assignment)}
          </option>
        ))}
      </select>
      {isSwitching ? <span className="role-switcher__status">Switching…</span> : null}
      {error ? <span className="role-switcher__error" role="alert">{error}</span> : null}
    </div>
  )
}

export function TenantLayout() {
  const [navigationOpen, setNavigationOpen] = useState(false)
  const { user } = useTenantAuth()
  const permissions = Array.isArray(user?.permissions)
    ? user.permissions.filter((permission): permission is string => typeof permission === 'string')
    : []
  const links = navigation.filter((link) =>
    link.permissions.length === 0 || link.permissions.some((permission) => permissions.includes(permission)),
  )
  const closeNavigation = () => setNavigationOpen(false)

  return (
    <div className="app-shell">
      <Sidebar brand="Gatherly" label="Main navigation" links={links} logoSrc={logoSrc} onNavigate={closeNavigation} open={navigationOpen} />
      <div className="app-main">
        <header className="app-topbar">
          <div className="topbar-actions">
            <button aria-controls="app-sidebar" aria-expanded={navigationOpen} aria-label={navigationOpen ? 'Close navigation' : 'Open navigation'} className="icon-button mobile-menu-button" onClick={() => setNavigationOpen((open) => !open)} type="button">
              {navigationOpen ? <X aria-hidden="true" size={18} /> : <Menu aria-hidden="true" size={18} />}
            </button>
          </div>
          <div className="topbar-actions">
            <RoleSwitcher />
            <AuthSessionActions scope="tenant" />
            <ThemeSwitcher />
          </div>
        </header>
        <main className="app-content"><Outlet /></main>
      </div>
    </div>
  )
}
