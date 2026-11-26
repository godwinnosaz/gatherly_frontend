import { useQuery } from '@tanstack/react-query'
import {
  dashboardQueryKey,
  getAttendanceSummary,
  getBranchOverview,
  getEventsReport,
  getMembershipReport,
} from '../dashboard/dashboard-api'
import {
  financeQueryKey,
  getFinanceAccounts,
  getFinanceCategories,
  getFinanceReport,
  type FinanceReport,
} from '../finance/finance-api'
import { getBranches, getDepartments, structureQueryKey } from '../organization-structure/organization-structure-api'
import { getFollowUpAnalytics, type FollowUpAnalytics } from '../engagement/engagement-api'
import { useFollowUpCampaigns } from '../engagement/use-engagement'
import { useCommunicationUsage } from '../communications/use-communications'
import {
  dateAttendanceQueryKey,
  followUpAnalyticsQueryKey,
  getDateAttendanceReport,
} from './reports-api'

export function useMembershipReport(startDate: string, endDate: string, enabled: boolean) {
  return useQuery({
    queryKey: [...dashboardQueryKey, 'membership-report', startDate, endDate],
    queryFn: () => getMembershipReport(startDate, endDate),
    enabled,
    staleTime: 60_000,
  })
}

export function useEventsReport(enabled: boolean) {
  return useQuery({
    queryKey: [...dashboardQueryKey, 'events'],
    queryFn: getEventsReport,
    enabled,
    staleTime: 60_000,
  })
}

export function useAttendanceSummary(enabled: boolean) {
  return useQuery({
    queryKey: [...dashboardQueryKey, 'attendance'],
    queryFn: getAttendanceSummary,
    enabled,
    staleTime: 60_000,
  })
}

export function useBranchOverview(enabled: boolean) {
  return useQuery({
    queryKey: [...dashboardQueryKey, 'branch-overview'],
    queryFn: getBranchOverview,
    enabled,
    staleTime: 60_000,
  })
}

export function useDateAttendanceReport(
  input: { startDate: string; endDate: string; departmentId: string },
  enabled: boolean,
) {
  return useQuery({
    queryKey: [...dateAttendanceQueryKey, input],
    queryFn: () => getDateAttendanceReport(input),
    enabled,
    staleTime: 60_000,
  })
}

export function useReportBranches(enabled: boolean) {
  return useQuery({
    queryKey: [...structureQueryKey, 'branches', 'all'],
    queryFn: () => getBranches(),
    enabled,
    staleTime: 60_000,
  })
}

export function useReportDepartments(enabled: boolean) {
  return useQuery({
    queryKey: [...structureQueryKey, 'departments'],
    queryFn: getDepartments,
    enabled,
    staleTime: 60_000,
  })
}

export function useFinanceReport(
  input: {
    startDate: string
    endDate: string
    accountId: string
    categoryId: string
    branchId: string
  },
  enabled: boolean,
) {
  return useQuery<FinanceReport>({
    queryKey: [
      ...financeQueryKey,
      'report',
      input.startDate,
      input.endDate,
      input.accountId,
      input.categoryId,
      input.branchId,
    ],
    queryFn: () => getFinanceReport(input),
    enabled,
    staleTime: 60_000,
  })
}

export function useReportFinanceCategories(enabled: boolean) {
  return useQuery({
    queryKey: [...financeQueryKey, 'categories'],
    queryFn: getFinanceCategories,
    enabled,
    staleTime: 60_000,
  })
}

export function useReportFinanceAccounts(enabled: boolean) {
  return useQuery({
    queryKey: [...financeQueryKey, 'accounts'],
    queryFn: getFinanceAccounts,
    enabled,
    staleTime: 60_000,
  })
}

export function useReportFollowUpCampaigns(
  input: { page: number; status: 'all' | 'draft' | 'active' | 'paused' | 'completed' | 'archived'; branchId: string },
  enabled: boolean,
) {
  return useFollowUpCampaigns(input, enabled)
}

export function useReportFollowUpAnalytics(
  campaignId: string,
  branchId: string,
  enabled: boolean,
) {
  return useQuery<FollowUpAnalytics>({
    queryKey: [...followUpAnalyticsQueryKey, campaignId, branchId],
    queryFn: () => getFollowUpAnalytics(campaignId, branchId),
    enabled,
    staleTime: 30_000,
  })
}

export function useReportCommunicationUsage(period: string, enabled: boolean) {
  return useCommunicationUsage(period, enabled)
}
