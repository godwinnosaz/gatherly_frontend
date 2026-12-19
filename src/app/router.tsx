import { Suspense, type ReactNode } from 'react'
import { createBrowserRouter, Navigate } from 'react-router-dom'
import { AuthPageRoute } from './AuthPageRoute'
import { RequirePlatformAuth } from './route-guards/RequirePlatformAuth'
import { RequireTenantAuth } from './route-guards/RequireTenantAuth'
import { PlatformLayout } from '../layouts/PlatformLayout'
import { PublicLayout } from '../layouts/PublicLayout'
import { TenantLayout } from '../layouts/TenantLayout'
import { BillingPageBoundary } from '../features/billing/BillingPageBoundary'
import { LoadingIndicator } from '../shared/components/Feedback'
import {
  AttendancePage,
  BillingCallbackRoute,
  BillingPage,
  CommunicationsPage,
  EngagementPage,
  EventsPage,
  FinancePage,
  MembersPage,
  OrganizationOnboardingPage,
  OrganizationStructurePage,
  PlatformAdminsPage,
  PlatformAuditLogsPage,
  PlatformBillingPage,
  PlatformDiagnosticsPage,
  PlatformSupportPage,
  PlatformEntitlementsPage,
  PlatformOverviewPage,
  PlatformOrganizationsPage,
  PlatformOwnerSetupPage,
  PublicEventPage,
  PublicHomePage,
  ReportsPage,
  SettingsPage,
  SupportPage,
  RolesManagementPage,
  TenantWorkspaceDestination,
} from './lazy-pages'

function withRouteFallback(element: ReactNode) {
  return (
    <Suspense
      fallback={
        <div className="route-loading">
          <LoadingIndicator label="Loading Gatherly" />
        </div>
      }
    >
      {element}
    </Suspense>
  )
}

export const appRouteObjects = [
  {
    element: <PublicLayout />,
    children: [
      { path: '/', element: withRouteFallback(<PublicHomePage />) },
      { path: '/events/:eventId', element: withRouteFallback(<PublicEventPage />) },
      {
        path: '/login',
        element: <AuthPageRoute scope="tenant" />,
      },
      {
        path: '/register',
        element: <AuthPageRoute mode="register" scope="tenant" />,
      },
      {
        path: '/platform/login',
        element: <AuthPageRoute scope="platform" />,
      },
      { path: '/platform/initial-setup', element: withRouteFallback(<PlatformOwnerSetupPage />) },
      { path: '/dashboard/billing', element: withRouteFallback(<BillingCallbackRoute />) },
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
  {
    element: <RequireTenantAuth />,
    children: [
      {
        path: '/app',
        element: <TenantLayout />,
        children: [
          { index: true, element: withRouteFallback(<TenantWorkspaceDestination />) },
          { path: 'foundation', element: <Navigate to="/app" replace /> },
          { path: 'onboarding', element: withRouteFallback(<OrganizationOnboardingPage />) },
          { path: 'structure/*', element: withRouteFallback(<OrganizationStructurePage />) },
          { path: 'members', element: withRouteFallback(<MembersPage />) },
          { path: 'events', element: withRouteFallback(<EventsPage />) },
          { path: 'events/:eventId', element: withRouteFallback(<EventsPage />) },
          { path: 'attendance', element: withRouteFallback(<AttendancePage />) },
          { path: 'attendance/:sessionId', element: withRouteFallback(<AttendancePage />) },
          { path: 'finance', element: withRouteFallback(<FinancePage />) },
          { path: 'billing', element: withRouteFallback(<BillingPageBoundary><BillingPage /></BillingPageBoundary>) },
          { path: 'engagement', element: withRouteFallback(<EngagementPage />) },
          { path: 'communications', element: withRouteFallback(<CommunicationsPage />) },
          { path: 'reports', element: withRouteFallback(<ReportsPage />) },
          { path: 'settings', element: withRouteFallback(<SettingsPage />) },
          { path: 'support', element: withRouteFallback(<SupportPage />) },
          { path: 'roles', element: withRouteFallback(<RolesManagementPage />) },
        ],
      },
    ],
  },
  {
    element: <RequirePlatformAuth />,
    children: [
      {
        path: '/platform',
        element: <PlatformLayout />,
        children: [
          { index: true, element: withRouteFallback(<PlatformOverviewPage />) },
          { path: 'foundation', element: <Navigate to="/platform" replace /> },
          { path: 'organizations', element: withRouteFallback(<PlatformOrganizationsPage />) },
          { path: 'organizations/:tenantId', element: withRouteFallback(<PlatformOrganizationsPage />) },
          { path: 'billing', element: withRouteFallback(<PlatformBillingPage />) },
          { path: 'support', element: withRouteFallback(<PlatformSupportPage />) },
          { path: 'diagnostics', element: withRouteFallback(<PlatformDiagnosticsPage />) },
          { path: 'admins', element: withRouteFallback(<PlatformAdminsPage />) },
          { path: 'audit-logs', element: withRouteFallback(<PlatformAuditLogsPage />) },
          { path: 'entitlements', element: withRouteFallback(<PlatformEntitlementsPage />) },
        ],
      },
    ],
  },
]

export const appRouter = createBrowserRouter(appRouteObjects)
