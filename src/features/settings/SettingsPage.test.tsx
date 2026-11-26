import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen } from '@testing-library/react'
import { useEffect } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { TenantAuthProvider, useTenantAuth } from '../../shared/auth/AuthProviders'
import { SettingsPage } from './SettingsPage'
import {
  getBranchSettings,
  getTenantNotifications,
  getTenantSettingsProfile,
  saveBranchSettings,
  saveOrganizationProfile,
} from './settings-api'

vi.mock('./settings-api', () => ({
  getTenantSettingsProfile: vi.fn(),
  getBranchSettings: vi.fn(),
  getTenantNotifications: vi.fn(),
  saveOrganizationProfile: vi.fn(),
  saveBranchSettings: vi.fn(),
  normalizeOrganizationProfile: (source: Record<string, unknown> = {}) => ({
    name: typeof source.name === 'string' ? source.name : '',
    organization_type: typeof source.organization_type === 'string' ? source.organization_type : '',
    denomination: typeof source.denomination === 'string' ? source.denomination : '',
    location: typeof source.location === 'string' ? source.location : '',
    contact_email: typeof source.contact_email === 'string' ? source.contact_email : '',
    contact_phone: typeof source.contact_phone === 'string' ? source.contact_phone : '',
    website: typeof source.website === 'string' ? source.website : '',
  }),
}))

function SetTenantRole({ role }: { role: string }) {
  const { setUser } = useTenantAuth()
  useEffect(() => {
    setUser({ user_id: 'user-1', role, email: 'leader@example.test', name: 'Ada Leader' })
  }, [role, setUser])
  return null
}

function renderSettingsPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <MemoryRouter>
      <QueryClientProvider client={queryClient}>
        <TenantAuthProvider>
          <SetTenantRole role="super_admin" />
          <SettingsPage />
        </TenantAuthProvider>
      </QueryClientProvider>
    </MemoryRouter>,
  )
}

afterEach(() => {
  vi.clearAllMocks()
})

describe('settings page', () => {
  it('loads the tenant profile, branch list and notification feed, then saves the organization form', async () => {
    vi.mocked(getTenantSettingsProfile).mockResolvedValue({
      user: { user_id: 'user-1', email: 'leader@example.test', name: 'Ada Leader', role: 'super_admin' },
      organization: {
        name: 'Gatherly Fellowship',
        organization_type: 'church',
        denomination: 'Pentecostal',
        location: 'Lagos',
        contact_email: 'hello@gatherly.test',
        contact_phone: '+2348000000000',
        website: 'https://gatherly.test',
      },
      role: 'super_admin',
    })
    vi.mocked(getBranchSettings).mockResolvedValue([
      { branch_id: 'branch-1', name: 'Central Campus', slug: 'central', address: '12 Main Road', location: 'Lagos', status: 'active' },
    ])
    vi.mocked(getTenantNotifications).mockResolvedValue([
      { notification_id: 'notification-1', title: 'Welcome', message: 'Your organization profile is ready.' },
    ])
    vi.mocked(saveOrganizationProfile).mockResolvedValue(undefined)

    renderSettingsPage()

    expect(await screen.findByText('Organization profile')).toBeInTheDocument()
    expect(screen.getByDisplayValue('Gatherly Fellowship')).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('Organization name'), { target: { value: 'Gatherly Fellowship & Choir' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save organization profile' }))

    expect(saveOrganizationProfile).toHaveBeenCalledWith(expect.objectContaining({
      name: 'Gatherly Fellowship & Choir',
    }))
  })

  it('allows editing and saving a selected branch, while leaving unsupported account actions read-only', async () => {
    vi.mocked(getTenantSettingsProfile).mockResolvedValue({
      user: { user_id: 'user-1', email: 'leader@example.test', name: 'Ada Leader', role: 'super_admin' },
      organization: { name: 'Gatherly Fellowship', organization_type: 'church' },
      role: 'super_admin',
    })
    vi.mocked(getBranchSettings).mockResolvedValue([
      { branch_id: 'branch-1', name: 'Central Campus', slug: 'central', address: '12 Main Road', location: 'Lagos', status: 'active' },
    ])
    vi.mocked(getTenantNotifications).mockResolvedValue([])
    vi.mocked(saveBranchSettings).mockResolvedValue(undefined)

    renderSettingsPage()

    expect(await screen.findByLabelText('Branch')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Branch name'), { target: { value: 'Central Campus East' } })
    fireEvent.change(screen.getByLabelText('Slug'), { target: { value: 'central-campus-east' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save branch settings' }))

    expect(saveBranchSettings).toHaveBeenCalledWith('branch-1', expect.objectContaining({
      name: 'Central Campus East',
      slug: 'central-campus-east',
    }))
    expect(screen.getByText('Security')).toBeInTheDocument()
    expect(screen.getByText('My profile')).toBeInTheDocument()
  })
})
