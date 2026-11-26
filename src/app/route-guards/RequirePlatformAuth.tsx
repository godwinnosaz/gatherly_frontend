import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { usePlatformAuth } from '../../shared/auth/AuthProviders'

export function RequirePlatformAuth() {
  const { isAuthenticated } = usePlatformAuth()
  const location = useLocation()

  if (!isAuthenticated) {
    return <Navigate to="/platform/login" replace state={{ from: location.pathname }} />
  }

  return <Outlet />
}
