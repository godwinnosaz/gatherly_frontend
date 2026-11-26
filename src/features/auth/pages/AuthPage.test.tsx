import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { appRouteObjects } from '../../../app/router'
import { AppProviders } from '../../../app/providers/AppProviders'
import { platformTokenStore, tenantTokenStore } from '../../../shared/auth/token-store'
import { getTenantProfile, loginTenant, registerTenant } from '../auth-api'
import { getOnboardingStatus } from '../../onboarding/onboarding-api'

vi.mock('../auth-api', () => ({
  getPlatformProfile: vi.fn(),
  getTenantProfile: vi.fn(),
  loginPlatform: vi.fn(),
  loginTenant: vi.fn(),
  logout: vi.fn(),
  registerTenant: vi.fn(),
}))

vi.mock('../../onboarding/onboarding-api', () => ({
  completeOnboarding: vi.fn(),
  getOnboardingStatus: vi.fn(),
  initializeDepartments: vi.fn(),
  onboardingStatusQueryKey: ['tenant-onboarding-status'],
  updateOrganizationDetails: vi.fn(),
}))

afterEach(() => {
  vi.clearAllMocks()
})

describe('tenant registration acknowledgement', () => {
  it('shows when the server could not revoke a signed-out session', async () => {
    const router = createMemoryRouter(appRouteObjects, {
      initialEntries: [{
        pathname: '/login',
        state: {
          logoutWarning:
            'You are signed out on this device, but the server could not revoke the session. It may remain active until it expires.',
        },
      }],
    })

    render(
      <AppProviders>
        <RouterProvider router={router} />
      </AppProviders>,
    )

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'the server could not revoke the session',
    )
  })

  it('keeps the 12-character minimum for registration', async () => {
    const user = userEvent.setup()
    const router = createMemoryRouter(appRouteObjects, { initialEntries: ['/register'] })

    render(
      <AppProviders>
        <RouterProvider router={router} />
      </AppProviders>,
    )

    await user.type(await screen.findByLabelText('Organization name'), 'Gatherly Group')
    await user.type(await screen.findByLabelText('Email address'), 'member@example.com')
    await user.type(screen.getByLabelText('Password'), 'short')
    await user.click(screen.getByRole('button', { name: 'Create organization' }))

    expect(await screen.findByText('Use at least 12 characters for your password')).toBeInTheDocument()
    expect(registerTenant).not.toHaveBeenCalled()
  })

  it('returns to sign-in without creating an in-memory session', async () => {
    tenantTokenStore.clear()
    platformTokenStore.clear()
    vi.mocked(registerTenant).mockResolvedValue(undefined)
    const user = userEvent.setup()
    const router = createMemoryRouter(appRouteObjects, { initialEntries: ['/register'] })

    render(
      <AppProviders>
        <RouterProvider router={router} />
      </AppProviders>,
    )

    await user.type(await screen.findByLabelText('Organization name'), 'Gatherly Group')
    await user.type(await screen.findByLabelText('Email address'), 'member@example.com')
    await user.type(await screen.findByLabelText('Password'), 'password-at-least-12')
    await user.click(screen.getByRole('button', { name: 'Create organization' }))

    expect(await screen.findByRole('status')).toHaveTextContent(
      'If registration can be completed, sign in with those details.',
    )
    expect(registerTenant).toHaveBeenCalledWith(
      'member@example.com',
      'password-at-least-12',
      'Gatherly Group',
    )
    expect(getTenantProfile).not.toHaveBeenCalled()
    expect(tenantTokenStore.get()).toBeNull()
    expect(platformTokenStore.get()).toBeNull()
  })
})

describe('tenant onboarding profile prefill', () => {
  it('uses the organization returned by the existing sign-in profile request', async () => {
    tenantTokenStore.clear()
    platformTokenStore.clear()
    vi.mocked(loginTenant).mockResolvedValue({
      accessToken: 'tenant-access-token',
      user: { user_id: 'owner-1', email: 'owner@example.com', name: 'Owner' },
    })
    vi.mocked(getTenantProfile).mockResolvedValue({
      user: { user_id: 'owner-1', email: 'owner@example.com', name: 'Owner' },
      organization: {
        name: 'Gatherly Fellowship',
        ministry_type: 'Church',
        denomination: 'Independent',
        location: 'Lagos',
        contact_email: 'office@example.com',
        contact_phone: '+2348000000000',
        website: 'https://example.org',
      },
    })
    vi.mocked(getOnboardingStatus).mockResolvedValue({
      onboardingStep: 1,
      completed: false,
    })
    const user = userEvent.setup()
    const router = createMemoryRouter(appRouteObjects, { initialEntries: ['/login'] })

    render(
      <AppProviders>
        <RouterProvider router={router} />
      </AppProviders>,
    )

    await user.type(await screen.findByLabelText('Email address'), 'owner@example.com')
    await user.type(screen.getByLabelText('Password'), 'password')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))

    expect(screen.queryByText('Use at least 12 characters for your password')).not.toBeInTheDocument()
    expect(await screen.findByLabelText('Organization name')).toHaveValue('Gatherly Fellowship')
    expect(screen.getByLabelText('Organization type')).toHaveValue('Church')
    expect(screen.getByLabelText('Organization contact email')).toHaveValue('office@example.com')
  })
})
