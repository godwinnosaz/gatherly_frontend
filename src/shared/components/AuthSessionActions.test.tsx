import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createMemoryRouter, RouterProvider, useLocation } from 'react-router-dom'
import { logout } from '../../features/auth/auth-api'
import { ApiError } from '../api/api-error'
import { PlatformAuthProvider, TenantAuthProvider } from '../auth/AuthProviders'
import { platformTokenStore, tenantTokenStore } from '../auth/token-store'
import { AuthSessionActions } from './AuthSessionActions'

vi.mock('../../features/auth/auth-api', () => ({
  logout: vi.fn(),
}))

function LocationProbe() {
  const location = useLocation()
  const warning = location.state?.logoutWarning
  return (
    <div data-testid="destination">
      {location.pathname}
      {typeof warning === 'string' ? ` ${warning}` : ''}
    </div>
  )
}

function renderSignOut(scope: 'tenant' | 'platform') {
  const initialPath = scope === 'tenant' ? '/app' : '/platform'
  const router = createMemoryRouter(
    [
      {
        path: initialPath,
        element: <AuthSessionActions scope={scope} />,
      },
      { path: '/login', element: <LocationProbe /> },
      { path: '/platform/login', element: <LocationProbe /> },
    ],
    { initialEntries: [initialPath] },
  )

  render(
    <TenantAuthProvider>
      <PlatformAuthProvider>
        <RouterProvider router={router} />
      </PlatformAuthProvider>
    </TenantAuthProvider>,
  )
}

afterEach(() => {
  tenantTokenStore.clear()
  platformTokenStore.clear()
  vi.clearAllMocks()
})

describe('AuthSessionActions', () => {
  it('ends the tenant session and preserves the platform session', async () => {
    tenantTokenStore.set('tenant-token')
    platformTokenStore.set('platform-token')
    vi.mocked(logout).mockResolvedValue(undefined)
    renderSignOut('tenant')

    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }))

    expect(await screen.findByTestId('destination')).toHaveTextContent('/login')
    expect(logout).toHaveBeenCalledWith('tenant')
    expect(tenantTokenStore.get()).toBeNull()
    expect(platformTokenStore.get()).toBe('platform-token')
  })

  it('clears local credentials and explains when server logout fails', async () => {
    tenantTokenStore.set('tenant-token')
    platformTokenStore.set('platform-token')
    vi.mocked(logout).mockRejectedValue(new Error('Network unavailable'))
    renderSignOut('platform')

    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }))

    const destination = await screen.findByTestId('destination')
    expect(destination).toHaveTextContent('/platform/login')
    expect(destination).toHaveTextContent('server could not revoke the session')
    expect(platformTokenStore.get()).toBeNull()
    expect(tenantTokenStore.get()).toBe('tenant-token')
  })

  it('clears an expired session without showing a revocation warning', async () => {
    tenantTokenStore.set('expired-token')
    vi.mocked(logout).mockRejectedValue(new ApiError('Unauthorized', 401, null, null))
    renderSignOut('tenant')

    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }))

    const destination = await screen.findByTestId('destination')
    expect(destination).toHaveTextContent('/login')
    expect(destination).not.toHaveTextContent('server could not revoke the session')
    expect(tenantTokenStore.get()).toBeNull()
  })
})
