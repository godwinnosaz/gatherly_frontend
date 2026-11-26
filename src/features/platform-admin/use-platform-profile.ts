import { useQuery } from '@tanstack/react-query'
import { usePlatformAuth } from '../../shared/auth/AuthProviders'
import { getPlatformProfile, platformProfileQueryKey } from './platform-admin-api'

export function usePlatformProfile() {
  const { accessToken, user } = usePlatformAuth()
  const platformUserId = typeof user?.platform_user_id === 'string'
    ? user.platform_user_id
    : 'unresolved-session'

  return useQuery({
    queryKey: platformProfileQueryKey(platformUserId),
    queryFn: getPlatformProfile,
    enabled: Boolean(accessToken),
    retry: false,
    refetchOnMount: 'always',
  })
}
