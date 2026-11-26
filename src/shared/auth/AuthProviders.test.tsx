import { act, fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import {
  PlatformAuthProvider,
  TenantAuthProvider,
  usePlatformAuth,
  useTenantAuth,
} from './AuthProviders'
import {
  AUTH_EXPIRED_EVENT,
  platformTokenStore,
  tenantTokenStore,
} from './token-store'

function TenantProbe() {
  const auth = useTenantAuth()
  return (
    <div>
      <output data-testid="tenant-state">{String(auth.isAuthenticated)}</output>
      <button onClick={() => auth.setAccessToken('tenant-token')} type="button">
        Set tenant token
      </button>
    </div>
  )
}

function PlatformProbe() {
  const auth = usePlatformAuth()
  return (
    <div>
      <output data-testid="platform-state">{String(auth.isAuthenticated)}</output>
      <button onClick={() => auth.setAccessToken('platform-token')} type="button">
        Set platform token
      </button>
    </div>
  )
}

describe('authentication providers', () => {
  it('does not let tenant and platform authentication state cross scopes', () => {
    tenantTokenStore.clear()
    platformTokenStore.clear()
    render(
      <TenantAuthProvider>
        <PlatformAuthProvider>
          <TenantProbe />
          <PlatformProbe />
        </PlatformAuthProvider>
      </TenantAuthProvider>,
    )

    fireEvent.click(screen.getByRole('button', { name: 'Set tenant token' }))
    expect(screen.getByTestId('tenant-state')).toHaveTextContent('true')
    expect(screen.getByTestId('platform-state')).toHaveTextContent('false')

    fireEvent.click(screen.getByRole('button', { name: 'Set platform token' }))
    expect(screen.getByTestId('tenant-state')).toHaveTextContent('true')
    expect(screen.getByTestId('platform-state')).toHaveTextContent('true')
  })

  it('clears only the scope named by an unauthorized-response event', () => {
    tenantTokenStore.clear()
    platformTokenStore.clear()
    render(
      <TenantAuthProvider>
        <PlatformAuthProvider>
          <TenantProbe />
          <PlatformProbe />
        </PlatformAuthProvider>
      </TenantAuthProvider>,
    )

    fireEvent.click(screen.getByRole('button', { name: 'Set tenant token' }))
    fireEvent.click(screen.getByRole('button', { name: 'Set platform token' }))
    act(() => {
      window.dispatchEvent(new CustomEvent(AUTH_EXPIRED_EVENT, { detail: { scope: 'tenant' } }))
    })

    expect(screen.getByTestId('tenant-state')).toHaveTextContent('false')
    expect(screen.getByTestId('platform-state')).toHaveTextContent('true')
  })
})
