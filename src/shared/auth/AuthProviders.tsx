import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type PropsWithChildren,
} from 'react'
import {
  AUTH_EXPIRED_EVENT,
  platformTokenStore,
  tenantTokenStore,
  type AuthExpiredDetail,
  type AuthScope,
  type MemoryAccessTokenStore,
} from './token-store'

export interface AuthContextValue {
  accessToken: string | null
  user: Record<string, unknown> | null
  isAuthenticated: boolean
  setAccessToken: (token: string) => void
  setUser: (user: Record<string, unknown>) => void
  clearSession: () => void
}

const TenantAuthContext = createContext<AuthContextValue | null>(null)
const PlatformAuthContext = createContext<AuthContextValue | null>(null)

function useScopedAuthValue(
  scope: AuthScope,
  tokenStore: MemoryAccessTokenStore,
): AuthContextValue {
  const [accessToken, setTokenState] = useState<string | null>(() => tokenStore.get())
  const [user, setUserState] = useState<Record<string, unknown> | null>(() => tokenStore.getUser())

  const setAccessToken = useCallback(
    (token: string) => {
      tokenStore.set(token)
      setTokenState(token)
    },
    [tokenStore],
  )

  const setUser = useCallback(
    (nextUser: Record<string, unknown>) => {
      tokenStore.setUser(nextUser)
      setUserState(nextUser)
    },
    [tokenStore],
  )

  const clearSession = useCallback(() => {
    tokenStore.clear()
    setTokenState(null)
    setUserState(null)
  }, [tokenStore])

  useEffect(() => {
    function handleAuthExpired(event: Event) {
      const detail = (event as CustomEvent<AuthExpiredDetail>).detail
      if (detail?.scope === scope) {
        clearSession()
      }
    }

    window.addEventListener(AUTH_EXPIRED_EVENT, handleAuthExpired)
    return () => window.removeEventListener(AUTH_EXPIRED_EVENT, handleAuthExpired)
  }, [clearSession, scope])

  return useMemo(
    () => ({
      accessToken,
      user,
      isAuthenticated: accessToken !== null,
      setAccessToken,
      setUser,
      clearSession,
    }),
    [accessToken, clearSession, setAccessToken, setUser, user],
  )
}

export function TenantAuthProvider({ children }: PropsWithChildren) {
  const value = useScopedAuthValue('tenant', tenantTokenStore)
  return <TenantAuthContext.Provider value={value}>{children}</TenantAuthContext.Provider>
}

export function PlatformAuthProvider({ children }: PropsWithChildren) {
  const value = useScopedAuthValue('platform', platformTokenStore)
  return <PlatformAuthContext.Provider value={value}>{children}</PlatformAuthContext.Provider>
}

export function useTenantAuth(): AuthContextValue {
  const context = useContext(TenantAuthContext)
  if (!context) {
    throw new Error('useTenantAuth must be used within TenantAuthProvider')
  }
  return context
}

export function usePlatformAuth(): AuthContextValue {
  const context = useContext(PlatformAuthContext)
  if (!context) {
    throw new Error('usePlatformAuth must be used within PlatformAuthProvider')
  }
  return context
}
