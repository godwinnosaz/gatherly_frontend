import { Activity, BarChart3, Building2, House, LifeBuoy, Menu, ScrollText, ShieldCheck, UsersRound, WalletCards, X } from 'lucide-react'
import { useState } from 'react'
import { Outlet } from 'react-router-dom'
import { ThemeSwitcher } from '../shared/components/ThemeSwitcher'
import { AuthSessionActions } from '../shared/components/AuthSessionActions'
import { Sidebar } from '../shared/components/Sidebar'
import { hasPlatformPermission } from '../features/platform-admin/platform-admin-api'
import { usePlatformProfile } from '../features/platform-admin/use-platform-profile'

export function PlatformLayout() {
  const [navigationOpen, setNavigationOpen] = useState(false)
  const profileQuery = usePlatformProfile()
  const profile = profileQuery.data
  const navigation = [
    { to: '/platform', label: 'Platform overview', icon: <House aria-hidden="true" size={18} />, end: true },
    ...(profile && hasPlatformPermission(profile, 'platform.organizations.read') ? [{
      to: '/platform/organizations',
      label: 'Churches & organisations',
      icon: <Building2 aria-hidden="true" size={18} />,
    }] : []),
    ...(profile && hasPlatformPermission(profile, 'platform.billing.read') ? [{
      to: '/platform/billing',
      label: 'Revenue & billing',
      icon: <BarChart3 aria-hidden="true" size={18} />,
    }] : []),
    ...(profile && hasPlatformPermission(profile, 'platform.support.read') ? [{
      to: '/platform/support',
      label: 'Customer support',
      icon: <LifeBuoy aria-hidden="true" size={18} />,
    }] : []),
    ...(profile && hasPlatformPermission(profile, 'platform.diagnostics.read') ? [{
      to: '/platform/diagnostics',
      label: 'System health',
      icon: <Activity aria-hidden="true" size={18} />,
    }] : []),
    ...(profile && (
      hasPlatformPermission(profile, 'platform.admins.read')
      || hasPlatformPermission(profile, 'platform.admins.manage')
    ) ? [{
      to: '/platform/admins',
      label: 'Platform administrators',
      icon: <UsersRound aria-hidden="true" size={18} />,
    }] : []),
    ...(profile && hasPlatformPermission(profile, 'platform.audit.read') ? [{
      to: '/platform/audit-logs',
      label: 'Audit logs',
      icon: <ScrollText aria-hidden="true" size={18} />,
    }] : []),
    ...(profile && hasPlatformPermission(profile, 'platform.entitlements.manage') ? [{
      to: '/platform/entitlements',
      label: 'Enterprise entitlements',
      icon: <WalletCards aria-hidden="true" size={18} />,
    }] : []),
  ]
  const closeNavigation = () => setNavigationOpen(false)

  return (
    <div className="app-shell">
      <Sidebar
        brand="Gatherly Platform"
        label="Platform administration navigation"
        links={navigation}
        logoSrc="/brand/gatherly-logo.png"
        onNavigate={closeNavigation}
        open={navigationOpen}
      />
      <div className="app-main">
        <header className="app-topbar">
          <div className="topbar-actions">
            <button
              aria-controls="app-sidebar"
              aria-expanded={navigationOpen}
              aria-label={navigationOpen ? 'Close navigation' : 'Open navigation'}
              className="icon-button mobile-menu-button"
              onClick={() => setNavigationOpen((open) => !open)}
              type="button"
            >
              {navigationOpen ? <X aria-hidden="true" size={18} /> : <Menu aria-hidden="true" size={18} />}
            </button>
            <ShieldCheck aria-hidden="true" size={17} />
            <span className="topbar-title">Platform administration</span>
          </div>
          <div className="topbar-actions">
            <AuthSessionActions scope="platform" />
            <ThemeSwitcher />
          </div>
        </header>
        <main className="app-content">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
