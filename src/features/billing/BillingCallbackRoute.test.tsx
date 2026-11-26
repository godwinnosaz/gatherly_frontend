import { render, screen } from '@testing-library/react'
import { createMemoryRouter, RouterProvider, useLocation } from 'react-router-dom'
import { afterEach, describe, expect, it } from 'vitest'
import { TenantAuthProvider } from '../../shared/auth/AuthProviders'
import { tenantTokenStore } from '../../shared/auth/token-store'
import { BillingCallbackRoute } from './BillingCallbackRoute'

function LocationText() {
  const location = useLocation()
  return <output>{`${location.pathname}${location.search}`}</output>
}

function SignInReturn() {
  const location = useLocation()
  const from = (location.state as { from?: string } | null)?.from ?? ''
  return <output aria-label="Billing return path">{from}</output>
}

function renderCallback(authenticated: boolean) {
  tenantTokenStore.clear()
  if (authenticated) tenantTokenStore.set('test-token')
  const router = createMemoryRouter(
    [
      { path: '/dashboard/billing', element: <BillingCallbackRoute /> },
      { path: '/login', element: <SignInReturn /> },
      { path: '/app/billing', element: <LocationText /> },
    ],
    { initialEntries: ['/dashboard/billing?status=success&reference=payment-ref'] },
  )
  return render(
    <TenantAuthProvider>
      <RouterProvider router={router} />
    </TenantAuthProvider>,
  )
}

afterEach(() => {
  tenantTokenStore.clear()
})

describe('billing payment return route', () => {
  it('preserves the provider return query through sign-in without changing AuthPage', async () => {
    renderCallback(false)
    expect(await screen.findByLabelText('Billing return path')).toHaveTextContent(
      '/app/billing?status=success&reference=payment-ref',
    )
  })

  it('routes an existing tenant session back to billing with its verification reference', async () => {
    renderCallback(true)
    expect(await screen.findByText('/app/billing?status=success&reference=payment-ref')).toBeInTheDocument()
  })
})
