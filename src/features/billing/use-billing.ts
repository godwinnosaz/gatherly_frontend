import { useQuery } from '@tanstack/react-query'
import {
  billingEntitlementsQueryKey,
  billingHistoryQueryKey,
  billingPlansQueryKey,
  billingStatusQueryKey,
  networkBillingQueryKey,
  getBillingEntitlements,
  getBillingHistory,
  getBillingPlans,
  getBillingStatus,
  getNetworkBilling,
} from './billing-api'

export function useBillingPlans(enabled: boolean) {
  return useQuery({
    queryKey: billingPlansQueryKey,
    queryFn: getBillingPlans,
    enabled,
    staleTime: 5 * 60_000,
  })
}

export function useBillingStatus(enabled: boolean) {
  return useQuery({
    queryKey: billingStatusQueryKey,
    queryFn: getBillingStatus,
    enabled,
    staleTime: 60_000,
  })
}

export function useBillingEntitlements(enabled: boolean) {
  return useQuery({
    queryKey: billingEntitlementsQueryKey,
    queryFn: getBillingEntitlements,
    enabled,
    staleTime: 60_000,
  })
}

export function useBillingHistory(enabled: boolean) {
  return useQuery({
    queryKey: billingHistoryQueryKey,
    queryFn: () => getBillingHistory(100),
    enabled,
    staleTime: 30_000,
  })
}

export function useNetworkBilling(enabled: boolean) {
  return useQuery({
    queryKey: networkBillingQueryKey,
    queryFn: getNetworkBilling,
    enabled,
    staleTime: 60_000,
  })
}
