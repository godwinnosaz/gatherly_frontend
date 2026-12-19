import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTenantAuth } from '../../shared/auth/AuthProviders'
import { hasTenantPermission } from '../../shared/auth/tenant-access'
import { getMembers, membersQueryKey } from '../members/members-api'
import { eventsQueryKey } from '../events/events-api'
import {
  getBranches,
  getDepartments,
  structureQueryKey,
} from '../organization-structure/organization-structure-api'
import {
  createEvent,
  dashboardQueryKey,
  getAttendanceSummary,
  getBranchOverview,
  getEvent,
  getEventsReport,
  getFinanceSummary,
  getMembershipReport,
} from './dashboard-api'

function readPermissions(user: Record<string, unknown> | null): string[] {
  return Array.isArray(user?.permissions)
    ? user.permissions.filter((permission): permission is string => typeof permission === 'string')
    : []
}

function readScopeType(user: Record<string, unknown> | null): string {
  const assignment = user?.active_assignment
  return assignment !== null && typeof assignment === 'object' &&
    typeof (assignment as Record<string, unknown>).scope_type === 'string'
    ? String((assignment as Record<string, unknown>).scope_type)
    : ''
}

function readDashboardKey(user: Record<string, unknown> | null): string {
  const assignment = user?.active_assignment
  if (assignment !== null && typeof assignment === 'object') {
    const key = (assignment as Record<string, unknown>).dashboard_key
    if (typeof key === 'string' && key.trim()) return key
  }
  return typeof user?.dashboard_key === 'string' ? user.dashboard_key : 'general'
}

const dashboardPanelsByTemplate: Record<string, string[]> = {
  general: ['membership', 'structure', 'events', 'attendance', 'finance'],
  admin: ['membership', 'structure', 'events', 'attendance', 'finance'],
  pastoral: ['membership', 'structure', 'events', 'attendance', 'finance'],
  leadership: ['membership', 'structure', 'events', 'attendance', 'finance'],
  administration: ['membership', 'structure', 'events', 'attendance'],
  finance: ['finance'],
  department: ['membership', 'events', 'attendance'],
  member: ['events'],
  network: ['membership', 'structure', 'events'],
}

export function useOrganizationDashboard({
  selectedBranchId,
  selectedEventId,
  startDate,
  endDate,
}: {
  selectedBranchId: string
  selectedEventId: string
  startDate: string
  endDate: string
}) {
  const queryClient = useQueryClient()
  const { user } = useTenantAuth()
  const permissions = readPermissions(user)
  const hasPermission = (...keys: string[]) => keys.some((key) => permissions.includes(key))
  const scopeType = readScopeType(user)
  const dashboardKey = readDashboardKey(user)
  const visiblePanels = new Set(dashboardPanelsByTemplate[dashboardKey] ?? dashboardPanelsByTemplate.general)
  const isOrganizationWide = scopeType === 'tenant'
  const canViewMembers = hasPermission('members.view')
  const canViewDepartments = hasPermission('departments.view', 'departments.manage')
  const canViewBranches = hasPermission('branches.view', 'branches.manage', 'branches.assign')
  const branchesQuery = useQuery({
    queryKey: [...structureQueryKey, 'branches', 'all'],
    queryFn: () => getBranches(),
    staleTime: 60_000,
  })
  const availableBranches = branchesQuery.data ?? []
  const selectedBranchIsAllowed = availableBranches.some((branch) => branch.branch_id === selectedBranchId)
  const branchContextId = isOrganizationWide
    ? selectedBranchId
    : selectedBranchIsAllowed
      ? selectedBranchId
      : availableBranches[0]?.branch_id ?? ''
  const hasBranchContext = isOrganizationWide || Boolean(branchContextId)
  const canLoadOrganizationReports =
    isOrganizationWide && !branchContextId && hasPermission('reports.view', 'network.overview')
  const canSeeBranchOverview = hasPermission('network.overview', 'branches.view')
  const canViewAttendance = hasPermission('attendance.view') && canLoadOrganizationReports
  const canViewFinance = hasPermission('finance.view')

  const departmentsQuery = useQuery({
    queryKey: [...structureQueryKey, 'departments'],
    queryFn: getDepartments,
    enabled: canViewDepartments && visiblePanels.has('structure'),
    staleTime: 60_000,
  })
  const totalMembersQuery = useQuery({
    queryKey: [...membersQueryKey, 'dashboard', 'total', branchContextId || null],
    queryFn: () =>
      getMembers({
        page: 1,
        limit: 1,
        search: '',
        status: 'all',
        branchId: branchContextId,
      }),
    enabled: hasBranchContext && canViewMembers && visiblePanels.has('membership'),
    staleTime: 60_000,
  })
  const activeMembersQuery = useQuery({
    queryKey: [...membersQueryKey, 'dashboard', 'active', branchContextId || null],
    queryFn: () =>
      getMembers({
        page: 1,
        limit: 1,
        search: '',
        status: 'active',
        branchId: branchContextId,
      }),
    enabled: hasBranchContext && canViewMembers && visiblePanels.has('membership'),
    staleTime: 60_000,
  })
  const membershipReportQuery = useQuery({
    queryKey: [...dashboardQueryKey, 'membership-report', startDate, endDate],
    queryFn: () => getMembershipReport(startDate, endDate),
    enabled:
      visiblePanels.has('membership') &&
      canLoadOrganizationReports &&
      Boolean(startDate) &&
      Boolean(endDate) &&
      startDate <= endDate,
    staleTime: 60_000,
  })
  const branchOverviewQuery = useQuery({
    queryKey: [...dashboardQueryKey, 'branch-overview'],
    queryFn: getBranchOverview,
    enabled: canSeeBranchOverview && visiblePanels.has('structure'),
    staleTime: 60_000,
  })
  const eventsReportQuery = useQuery({
    queryKey: [...dashboardQueryKey, 'events'],
    queryFn: getEventsReport,
    enabled: canLoadOrganizationReports && visiblePanels.has('events'),
    staleTime: 60_000,
  })
  const attendanceQuery = useQuery({
    queryKey: [...dashboardQueryKey, 'attendance'],
    queryFn: getAttendanceSummary,
    enabled: canViewAttendance && visiblePanels.has('attendance'),
    staleTime: 60_000,
  })
  const financeQuery = useQuery({
    queryKey: [...dashboardQueryKey, 'finance', branchContextId || null],
    queryFn: () => getFinanceSummary(branchContextId),
    enabled: canViewFinance && hasBranchContext && visiblePanels.has('finance'),
    staleTime: 60_000,
  })
  const eventDetailsQuery = useQuery({
    queryKey: [...dashboardQueryKey, 'event-details', selectedEventId],
    queryFn: () => getEvent(selectedEventId),
    enabled: canLoadOrganizationReports && visiblePanels.has('events') && Boolean(selectedEventId),
  })
  const eventMutation = useMutation({
    mutationFn: createEvent,
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: [...dashboardQueryKey, 'events'] }),
        queryClient.invalidateQueries({ queryKey: eventsQueryKey }),
      ])
    },
  })

  return {
    user,
    dashboardKey,
    canViewMembers,
    canViewBranches,
    canViewDepartments,
    showMembershipAnalytics: visiblePanels.has('membership') && (canLoadOrganizationReports || canViewMembers),
    showStructureOverview: visiblePanels.has('structure') && canSeeBranchOverview,
    showEvents: visiblePanels.has('events') && canLoadOrganizationReports,
    showAttendance: visiblePanels.has('attendance') && canViewAttendance,
    showFinance: visiblePanels.has('finance') && canViewFinance,
    canManageBranches: hasTenantPermission(user, 'branches.manage'),
    canManageDepartments: hasTenantPermission(user, 'departments.manage'),
    canCreateMembers: hasTenantPermission(user, 'members.create'),
    isOrganizationWide,
    branchContextId,
    canLoadOrganizationReports,
    canViewFinance,
    canSeeBranchOverview,
    canViewAttendance,
    canCreateEvent: hasPermission('events.create'),
    branchesQuery,
    departmentsQuery,
    totalMembersQuery,
    activeMembersQuery,
    membershipReportQuery,
    branchOverviewQuery,
    eventsReportQuery,
    attendanceQuery,
    financeQuery,
    eventDetailsQuery,
    eventMutation,
  }
}
