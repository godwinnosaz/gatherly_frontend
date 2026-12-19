import { lazy } from 'react'

export const PublicHomePage = lazy(() =>
  import('../pages/PublicHomePage').then((module) => ({ default: module.PublicHomePage })),
)
export const PublicEventPage = lazy(() =>
  import('../features/events/PublicEventPage').then((module) => ({ default: module.PublicEventPage })),
)
export const BillingCallbackRoute = lazy(() =>
  import('../features/billing/BillingCallbackRoute').then((module) => ({ default: module.BillingCallbackRoute })),
)
export const OrganizationOnboardingPage = lazy(() =>
  import('../features/onboarding/OrganizationOnboardingPage').then((module) => ({
    default: module.OrganizationOnboardingPage,
  })),
)
export const TenantWorkspaceDestination = lazy(() =>
  import('../features/onboarding/OrganizationOnboardingPage').then((module) => ({
    default: module.TenantWorkspaceDestination,
  })),
)
export const OrganizationStructurePage = lazy(() =>
  import('../features/organization-structure/OrganizationStructurePage').then((module) => ({
    default: module.OrganizationStructurePage,
  })),
)
export const MembersPage = lazy(() =>
  import('../features/members/MembersPage').then((module) => ({ default: module.MembersPage })),
)
export const EventsPage = lazy(() =>
  import('../features/events/EventsPage').then((module) => ({ default: module.EventsPage })),
)
export const AttendancePage = lazy(() =>
  import('../features/attendance/AttendancePage').then((module) => ({ default: module.AttendancePage })),
)
export const FinancePage = lazy(() =>
  import('../features/finance/FinancePage').then((module) => ({ default: module.FinancePage })),
)
export const BillingPage = lazy(() =>
  import('../features/billing/BillingPage').then((module) => ({ default: module.BillingPage })),
)
export const EngagementPage = lazy(() =>
  import('../features/engagement/EngagementPage').then((module) => ({ default: module.EngagementPage })),
)
export const CommunicationsPage = lazy(() =>
  import('../features/communications/CommunicationsPage').then((module) => ({
    default: module.CommunicationsPage,
  })),
)
export const ReportsPage = lazy(() =>
  import('../features/reports/ReportsPage').then((module) => ({ default: module.ReportsPage })),
)
export const SettingsPage = lazy(() =>
  import('../features/settings/SettingsPage').then((module) => ({ default: module.SettingsPage })),
)
export const RolesManagementPage = lazy(() =>
  import('../features/roles/RolesManagementPage').then((module) => ({ default: module.RolesManagementPage })),
)
export const SupportPage = lazy(() =>
  import('../features/support/SupportPage').then((module) => ({ default: module.SupportPage })),
)
export const PlatformOwnerSetupPage = lazy(() =>
  import('../features/platform-admin/PlatformOwnerSetupPage').then((module) => ({
    default: module.PlatformOwnerSetupPage,
  })),
)
export const PlatformOverviewPage = lazy(() =>
  import('../features/platform-admin/PlatformOverviewPage').then((module) => ({
    default: module.PlatformOverviewPage,
  })),
)
export const PlatformOrganizationsPage = lazy(() =>
  import('../features/platform-admin/PlatformOrganizationsPage').then((module) => ({
    default: module.PlatformOrganizationsPage,
  })),
)
export const PlatformBillingPage = lazy(() =>
  import('../features/platform-admin/PlatformBillingPage').then((module) => ({ default: module.PlatformBillingPage })),
)
export const PlatformDiagnosticsPage = lazy(() =>
  import('../features/platform-admin/PlatformDiagnosticsPage').then((module) => ({ default: module.PlatformDiagnosticsPage })),
)
export const PlatformSupportPage = lazy(() =>
  import('../features/platform-admin/PlatformSupportPage').then((module) => ({ default: module.PlatformSupportPage })),
)
export const PlatformAdminsPage = lazy(() =>
  import('../features/platform-admin/PlatformAdminsPage').then((module) => ({
    default: module.PlatformAdminsPage,
  })),
)
export const PlatformAuditLogsPage = lazy(() =>
  import('../features/platform-admin/PlatformAuditLogsPage').then((module) => ({
    default: module.PlatformAuditLogsPage,
  })),
)
export const PlatformEntitlementsPage = lazy(() =>
  import('../features/platform-admin/PlatformEntitlementsPage').then((module) => ({
    default: module.PlatformEntitlementsPage,
  })),
)
