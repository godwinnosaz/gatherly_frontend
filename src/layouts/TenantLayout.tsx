import { BarChart3, CalendarDays, ClipboardCheck, CreditCard, Heart, House, Menu, MessageSquare, Settings, UsersRound, Wallet, Building2, X } from 'lucide-react'
import { useState } from 'react'
import { Outlet } from 'react-router-dom'
import { useTenantAuth } from '../shared/auth/AuthProviders'
import { ThemeSwitcher } from '../shared/components/ThemeSwitcher'
import { AuthSessionActions } from '../shared/components/AuthSessionActions'
import { Sidebar } from '../shared/components/Sidebar'

const logoSrc = '/brand/gatherly-logo.png'
const navigation = [
  { to: '/app', label: 'Dashboard', icon: <House aria-hidden="true" size={18} />, end: true, section: 'Workspace' },
  { to: '/app/members', label: 'Members', icon: <UsersRound aria-hidden="true" size={18} />, section: 'Community' },
  { to: '/app/events', label: 'Events', icon: <CalendarDays aria-hidden="true" size={18} />, section: 'Community' },
  { to: '/app/attendance', label: 'Attendance', icon: <ClipboardCheck aria-hidden="true" size={18} />, section: 'Community' },
  { to: '/app/finance', label: 'Finance', icon: <Wallet aria-hidden="true" size={18} />, section: 'Operations' },
  { to: '/app/billing', label: 'Billing', icon: <CreditCard aria-hidden="true" size={18} />, section: 'Operations' },
  { to: '/app/engagement', label: 'Engagement', icon: <Heart aria-hidden="true" size={18} />, section: 'Engagement' },
  { to: '/app/communications', label: 'Communications', icon: <MessageSquare aria-hidden="true" size={18} />, section: 'Engagement' },
  { to: '/app/reports', label: 'Reports and analytics', icon: <BarChart3 aria-hidden="true" size={18} />, section: 'Administration' },
  { to: '/app/structure/departments', label: 'Departments', icon: <Building2 aria-hidden="true" size={18} />, section: 'Administration' },
  { to: '/app/settings', label: 'Settings', icon: <Settings aria-hidden="true" size={18} />, section: 'Administration' },
]
const financeNavigationRoles = ['super_admin', 'pastor', 'fellowship_admin', 'president', 'finance_officer', 'secretary', 'unit_head', 'department_leader']
const billingNavigationRoles = ['super_admin', 'pastor', 'fellowship_admin', 'fellowship_coordinator', 'platform_admin']
const reportsNavigationRoles = ['platform_admin', 'super_admin', 'pastor', 'fellowship_admin', 'president', 'finance_officer', 'fellowship_coordinator', 'department_leader']

export function TenantLayout() {
  const [navigationOpen, setNavigationOpen] = useState(false)
  const { user } = useTenantAuth()
  const role = typeof user?.role === 'string' ? user.role : ''
  const links = navigation.filter((link) =>
    (link.to !== '/app/finance' || financeNavigationRoles.includes(role)) &&
    (link.to !== '/app/billing' || billingNavigationRoles.includes(role)) &&
    (link.to !== '/app/reports' || reportsNavigationRoles.includes(role)),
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
            <AuthSessionActions scope="tenant" />
            <ThemeSwitcher />
          </div>
        </header>
        <main className="app-content"><Outlet /></main>
      </div>
    </div>
  )
}
