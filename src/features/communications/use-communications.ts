import { useQuery } from '@tanstack/react-query'
import {
  communicationChannelsQueryKey,
  communicationUsageQueryKey,
  getCommunicationChannels,
  getCommunicationUsage,
  getSmsHistory,
  smsHistoryQueryKey,
} from './communications-api'

export function useCommunicationChannels() {
  return useQuery({
    queryKey: communicationChannelsQueryKey,
    queryFn: getCommunicationChannels,
    staleTime: 60_000,
  })
}

export function useCommunicationUsage(period: string, enabled: boolean) {
  return useQuery({
    queryKey: [...communicationUsageQueryKey, period],
    queryFn: () => getCommunicationUsage(period),
    enabled,
    staleTime: 60_000,
  })
}

export function useSmsHistory(branchId: string, enabled: boolean) {
  return useQuery({
    queryKey: [...smsHistoryQueryKey, branchId],
    queryFn: () => getSmsHistory(branchId, 50),
    enabled,
    staleTime: 30_000,
  })
}
