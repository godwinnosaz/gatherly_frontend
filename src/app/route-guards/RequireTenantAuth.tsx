import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useTenantAuth } from '../../shared/auth/AuthProviders'

export function RequireTenantAuth() {
  const { isAuthenticated } = useTenantAuth()
  const location = useLocation()

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />
  }

  return <Outlet />
}
