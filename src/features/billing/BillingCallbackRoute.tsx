import { Navigate, useLocation } from 'react-router-dom'
import { useTenantAuth } from '../../shared/auth/AuthProviders'

export function BillingCallbackRoute() {
  const location = useLocation()
  const { isAuthenticated } = useTenantAuth()
  const returnPath = `/app/billing${location.search}${location.hash}`
  return isAuthenticated
    ? <Navigate replace to={returnPath} />
    : <Navigate replace state={{ from: returnPath }} to="/login" />
}
