import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AppProviders } from '../../app/providers/AppProviders'
import { appRouteObjects } from '../../app/router'
import { tenantTokenStore } from '../../shared/auth/token-store'
import {
  completeOnboarding,
  getOnboardingStatus,
  initializeDepartments,
  updateOrganizationDetails,
} from './onboarding-api'

vi.mock('./onboarding-api', () => ({
  completeOnboarding: vi.fn(),
  getOnboardingStatus: vi.fn(),
  initializeDepartments: vi.fn(),
  onboardingStatusQueryKey: ['tenant-onboarding-status'],
  updateOrganizationDetails: vi.fn(),
}))

vi.mock('../dashboard/DashboardPage', () => ({
  DashboardPage: () => <div>Dashboard ready</div>,
}))

afterEach(() => {
  vi.resetAllMocks()
  tenantTokenStore.clear()
})

function renderOnboarding() {
  tenantTokenStore.set('test-tenant-token')
  const router = createMemoryRouter(appRouteObjects, {
    initialEntries: ['/app/onboarding'],
  })
  return render(
    <AppProviders>
      <RouterProvider router={router} />
    </AppProviders>,
  )
}

describe('organization onboarding flow', () => {
  it('validates organization fields and retains them when moving between steps', async () => {
    vi.mocked(getOnboardingStatus).mockResolvedValue({
      onboardingStep: 1,
      completed: false,
    })
    const user = userEvent.setup()
    renderOnboarding()

    await user.click(await screen.findByRole('button', { name: /continue/i }, { timeout: 5000 }))
    expect(await screen.findByText('Enter your organization name')).toBeInTheDocument()
    expect(screen.getByText('Enter your organization type')).toBeInTheDocument()

    await user.type(screen.getByLabelText(/Organization name/), 'Gatherly Group')
    await user.type(screen.getByLabelText(/Organization type/), 'Church')
    await user.type(screen.getByLabelText('Location or address'), 'Lagos')
    await user.click(screen.getByRole('button', { name: /continue/i }))

    expect(await screen.findByRole('heading', { name: 'Initial departments' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /previous/i }))
    expect(screen.getByLabelText(/Organization name/)).toHaveValue('Gatherly Group')
    expect(screen.getByLabelText(/Location or address/)).toHaveValue('Lagos')
  })

  it('submits the verified payload, prevents duplicate submission, and follows confirmed status', async () => {
    vi.mocked(getOnboardingStatus)
      .mockResolvedValueOnce({ onboardingStep: 1, completed: false })
      .mockResolvedValueOnce({ onboardingStep: 3, completed: true })
    let releaseCompletion: (() => void) | undefined
    vi.mocked(completeOnboarding).mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          releaseCompletion = resolve
        }),
    )
    const user = userEvent.setup()
    renderOnboarding()

    await user.type(await screen.findByLabelText('Organization name'), 'Gatherly Group')
    await user.type(screen.getByLabelText('Organization type'), 'Church')
    await user.type(screen.getByLabelText('Organization contact email'), 'office@example.com')
    await user.click(screen.getByRole('button', { name: /continue/i }))
    await user.type(screen.getByLabelText('Department name'), 'Worship')
    await user.click(screen.getByRole('button', { name: /add department/i }))
    await user.click(screen.getByRole('button', { name: /continue/i }))
    expect(await screen.findByRole('heading', { name: 'Review and finish' })).toBeInTheDocument()
    await user.dblClick(screen.getByRole('button', { name: 'Complete setup' }))

    expect(await screen.findByRole('button', { name: 'Completing setup…' })).toBeDisabled()
    expect(updateOrganizationDetails).toHaveBeenCalledWith({
      name: 'Gatherly Group',
      organization_type: 'Church',
      denomination: '',
      location: '',
      contact_email: 'office@example.com',
      contact_phone: '',
      website: '',
    })
    expect(initializeDepartments).toHaveBeenCalledWith(['Worship'])
    expect(completeOnboarding).toHaveBeenCalledTimes(1)
    expect(updateOrganizationDetails).toHaveBeenCalledTimes(1)
    expect(initializeDepartments).toHaveBeenCalledTimes(1)

    releaseCompletion?.()
    expect(await screen.findByText('Dashboard ready')).toBeInTheDocument()
  })

  it('shows API errors and does not report successful completion', async () => {
    vi.mocked(getOnboardingStatus).mockResolvedValue({
      onboardingStep: 1,
      completed: false,
    })
    vi.mocked(updateOrganizationDetails).mockRejectedValue(new Error('Organization update failed'))
    const user = userEvent.setup()
    renderOnboarding()

    await user.type(await screen.findByLabelText('Organization name'), 'Gatherly Group')
    await user.type(screen.getByLabelText('Organization type'), 'Church')
    await user.click(screen.getByRole('button', { name: /continue/i }))
    await user.click(screen.getByRole('button', { name: /continue/i }))
    await user.click(screen.getByRole('button', { name: 'Complete setup' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Organization update failed')
    expect(completeOnboarding).not.toHaveBeenCalled()
    expect(screen.getByRole('heading', { name: 'Review and finish' })).toBeInTheDocument()
  })

  it('skips the departments endpoint when none are selected', async () => {
    vi.mocked(getOnboardingStatus).mockResolvedValue({
      onboardingStep: 1,
      completed: false,
    })
    vi.mocked(completeOnboarding).mockResolvedValue(undefined)
    const user = userEvent.setup()
    renderOnboarding()

    await user.type(await screen.findByLabelText('Organization name'), 'Gatherly Group')
    await user.type(screen.getByLabelText('Organization type'), 'Church')
    await user.click(screen.getByRole('button', { name: /continue/i }))
    await user.click(screen.getByRole('button', { name: /continue/i }))

    vi.mocked(getOnboardingStatus).mockResolvedValueOnce({
      onboardingStep: 3,
      completed: true,
    })
    await user.click(screen.getByRole('button', { name: 'Complete setup' }))
    expect(await screen.findByText('Dashboard ready')).toBeInTheDocument()
    expect(initializeDepartments).not.toHaveBeenCalled()
  })

  it('redirects to onboarding from the workspace home until setup is complete', async () => {
    vi.mocked(getOnboardingStatus).mockResolvedValue({
      onboardingStep: 1,
      completed: false,
    })
    tenantTokenStore.set('test-tenant-token')
    const router = createMemoryRouter(appRouteObjects, { initialEntries: ['/app'] })
    render(
      <AppProviders>
        <RouterProvider router={router} />
      </AppProviders>,
    )

    expect(await screen.findByRole('heading', { name: 'Organization information' })).toBeInTheDocument()
    expect(within(screen.getByLabelText('Onboarding progress')).getByText('Organization')).toBeInTheDocument()
  })
})
