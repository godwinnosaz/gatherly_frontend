import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTenantAuth } from '../../shared/auth/AuthProviders'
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

const organizationWideRoles = ['platform_admin', 'super_admin', 'pastor']
const financeRoles = ['super_admin', 'pastor', 'fellowship_admin', 'president', 'finance_officer']
const eventRoles = ['super_admin', 'pastor', 'fellowship_admin']
const networkOverviewRoles = ['super_admin', 'pastor', 'fellowship_coordinator']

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
  const role = typeof user?.role === 'string' ? user.role : ''
  const isOrganizationWide = organizationWideRoles.includes(role)
  const branchesQuery = useQuery({
    queryKey: [...structureQueryKey, 'branches', 'all'],
    queryFn: () => getBranches(),
    staleTime: 60_000,
  })
  const branchContextId =
    selectedBranchId || (!isOrganizationWide ? branchesQuery.data?.[0]?.branch_id ?? '' : '')
  const hasBranchContext = isOrganizationWide || Boolean(branchContextId)
  const canLoadOrganizationReports = isOrganizationWide && !branchContextId
  const canSeeBranchOverview = networkOverviewRoles.includes(role)
  const canViewAttendance = ['super_admin', 'pastor'].includes(role) && canLoadOrganizationReports

  const departmentsQuery = useQuery({
    queryKey: [...structureQueryKey, 'departments'],
    queryFn: getDepartments,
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
    enabled: hasBranchContext,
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
    enabled: hasBranchContext,
    staleTime: 60_000,
  })
  const membershipReportQuery = useQuery({
    queryKey: [...dashboardQueryKey, 'membership-report', startDate, endDate],
    queryFn: () => getMembershipReport(startDate, endDate),
    enabled:
      canLoadOrganizationReports &&
      Boolean(startDate) &&
      Boolean(endDate) &&
      startDate <= endDate,
    staleTime: 60_000,
  })
  const branchOverviewQuery = useQuery({
    queryKey: [...dashboardQueryKey, 'branch-overview'],
    queryFn: getBranchOverview,
    enabled: canSeeBranchOverview,
    staleTime: 60_000,
  })
  const eventsReportQuery = useQuery({
    queryKey: [...dashboardQueryKey, 'events'],
    queryFn: getEventsReport,
    enabled: canLoadOrganizationReports,
    staleTime: 60_000,
  })
  const attendanceQuery = useQuery({
    queryKey: [...dashboardQueryKey, 'attendance'],
    queryFn: getAttendanceSummary,
    enabled: canViewAttendance,
    staleTime: 60_000,
  })
  const canViewFinance = financeRoles.includes(role)
  const financeQuery = useQuery({
    queryKey: [...dashboardQueryKey, 'finance', branchContextId || null],
    queryFn: () => getFinanceSummary(branchContextId),
    enabled: canViewFinance && hasBranchContext,
    staleTime: 60_000,
  })
  const eventDetailsQuery = useQuery({
    queryKey: [...dashboardQueryKey, 'event-details', selectedEventId],
    queryFn: () => getEvent(selectedEventId),
    enabled: canLoadOrganizationReports && Boolean(selectedEventId),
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
    role,
    user,
    isOrganizationWide,
    branchContextId,
    canLoadOrganizationReports,
    canViewFinance,
    canSeeBranchOverview,
    canViewAttendance,
    canCreateEvent: eventRoles.includes(role),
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
