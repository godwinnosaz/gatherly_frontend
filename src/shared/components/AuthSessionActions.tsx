import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { logout } from '../../features/auth/auth-api'
import { usePlatformAuth, useTenantAuth } from '../auth/AuthProviders'
import { ApiError } from '../api/api-error'
import { Button } from './Button'

interface AuthSessionActionsProps {
  scope: 'tenant' | 'platform'
}

export function AuthSessionActions({ scope }: AuthSessionActionsProps) {
  const tenantAuth = useTenantAuth()
  const platformAuth = usePlatformAuth()
  const auth = scope === 'tenant' ? tenantAuth : platformAuth
  const navigate = useNavigate()
  const [isSigningOut, setIsSigningOut] = useState(false)

  async function handleSignOut() {
    setIsSigningOut(true)
    let logoutWarning: string | null = null
    try {
      await logout(scope)
    } catch (logoutError) {
      if (!(logoutError instanceof ApiError && logoutError.statusCode === 401)) {
        logoutWarning =
          'You are signed out on this device, but the server could not revoke the session. It may remain active until it expires.'
      }
    }
    auth.clearSession()
    navigate(scope === 'tenant' ? '/login' : '/platform/login', {
      replace: true,
      state: logoutWarning ? { logoutWarning } : null,
    })
  }

  return (
    <div className="auth-session-actions">
      <Button disabled={isSigningOut} onClick={handleSignOut} size="small" variant="ghost">
        {isSigningOut ? 'Signing out…' : 'Sign out'}
      </Button>
    </div>
  )
}
