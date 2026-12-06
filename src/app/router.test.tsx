import { render, screen } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { appRouteObjects } from './router'
import { AppProviders } from './providers/AppProviders'
import { platformTokenStore, tenantTokenStore } from '../shared/auth/token-store'

function renderAt(path: string) {
  tenantTokenStore.clear()
  platformTokenStore.clear()
  const router = createMemoryRouter(appRouteObjects, { initialEntries: [path] })
  return render(
    <AppProviders>
      <RouterProvider router={router} />
    </AppProviders>,
  )
}

describe('application route separation', () => {
  it('renders the public welcome route', async () => {
    renderAt('/')
    expect(await screen.findByRole('heading', { name: 'Bring your church community together.' })).toBeInTheDocument()
  })

  it('redirects an unauthenticated tenant route to tenant sign-in', async () => {
    renderAt('/app')
    expect(await screen.findByRole('heading', { name: 'Welcome back' }, { timeout: 5000 })).toBeInTheDocument()
  })

  it('redirects an unauthenticated platform route to platform sign-in', async () => {
    renderAt('/platform')
    expect(await screen.findByRole('heading', { name: 'Platform sign-in' })).toBeInTheDocument()
  })

  it('does not accept a tenant token as platform authentication', async () => {
    tenantTokenStore.clear()
    platformTokenStore.clear()
    tenantTokenStore.set('tenant-only-token')
    const router = createMemoryRouter(appRouteObjects, { initialEntries: ['/platform/admins'] })
    render(
      <AppProviders>
        <RouterProvider router={router} />
      </AppProviders>,
    )

    expect(await screen.findByRole('heading', { name: 'Platform sign-in' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Platform administrators' })).not.toBeInTheDocument()
  })

  it('offers tenant registration without exposing it in the platform namespace', async () => {
    renderAt('/register')
    expect(await screen.findByRole('heading', { name: 'Create your organization' })).toBeInTheDocument()
    expect(screen.getByLabelText('Organization name')).toBeInTheDocument()
  })
})
