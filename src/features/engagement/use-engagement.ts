import { useQuery } from '@tanstack/react-query'
import {
  announcementsQueryKey,
  followUpsQueryKey,
  notificationsQueryKey,
  getAnnouncements,
  getFollowUpCampaigns,
  getNotifications,
  type FollowUpStatus,
} from './engagement-api'

export function useAnnouncements() {
  return useQuery({
    queryKey: announcementsQueryKey,
    queryFn: getAnnouncements,
    staleTime: 60_000,
  })
}

export function useNotifications() {
  return useQuery({
    queryKey: notificationsQueryKey,
    queryFn: getNotifications,
    staleTime: 20_000,
  })
}

export function useFollowUpCampaigns(
  input: { page: number; status: FollowUpStatus | 'all'; branchId: string },
  enabled: boolean,
) {
  return useQuery({
    queryKey: [...followUpsQueryKey, input],
    queryFn: () => getFollowUpCampaigns({ ...input, limit: 25 }),
    enabled,
    staleTime: 30_000,
  })
}
