import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { useEffect } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { switchTenantRole } from '../features/auth/auth-api'
import { TenantAuthProvider, PlatformAuthProvider, useTenantAuth } from '../shared/auth/AuthProviders'
import { TenantLayout } from './TenantLayout'

vi.mock('../features/auth/auth-api', () => ({
  switchTenantRole: vi.fn(),
}))

vi.mock('../shared/components/ThemeSwitcher', () => ({
  ThemeSwitcher: () => <button type="button">Theme</button>,
}))

vi.mock('../shared/components/AuthSessionActions', () => ({
  AuthSessionActions: () => null,
}))

function SetTenantUser() {
  const { setUser } = useTenantAuth()
  useEffect(() => {
    setUser({
      role: 'finance_officer',
      name: 'Test User',
      permissions: ['members.create', 'finance.view'],
      roles: [
        {
          assignment_id: 1,
          role_key: 'finance_officer',
          role_name: 'Finance Officer',
          scope_type: 'branch',
          scope_id: 'branch-a',
          scope_name: 'Central Branch',
        },
        {
          assignment_id: 2,
          role_key: 'secretary',
          role_name: 'Secretary',
          scope_type: 'branch',
          scope_id: 'branch-a',
          scope_name: 'Central Branch',
        },
      ],
      active_assignment: {
        assignment_id: 1,
        role_key: 'finance_officer',
        scope_type: 'branch',
        scope_id: 'branch-a',
      },
    })
  }, [setUser])
  return null
}

function renderTenantLayout() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={queryClient}>
      <TenantAuthProvider>
        <PlatformAuthProvider>
          <SetTenantUser />
          <MemoryRouter initialEntries={['/app']}>
            <Routes>
              <Route path="/app" element={<TenantLayout />}>
                <Route index element={<p>Workspace content</p>} />
              </Route>
            </Routes>
          </MemoryRouter>
        </PlatformAuthProvider>
      </TenantAuthProvider>
    </QueryClientProvider>,
  )
}

afterEach(() => {
  vi.clearAllMocks()
})

describe('tenant role switcher', () => {
  it('switches the server-side role assignment and refreshes permission-based navigation', async () => {
    vi.mocked(switchTenantRole).mockResolvedValue({
      active_assignment: {
        assignment_id: 2,
        role_key: 'secretary',
        scope_type: 'branch',
        scope_id: 'branch-a',
      },
      role: 'secretary',
      permissions: ['attendance.view'],
      dashboard_key: 'administration',
      scope: { type: 'branch', id: 'branch-a' },
    })

    renderTenantLayout()
    expect(screen.getByRole('link', { name: 'Finance' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Attendance' })).not.toBeInTheDocument()

    fireEvent.change(screen.getByRole('combobox', { name: 'Switch workspace role' }), {
      target: { value: '2' },
    })

    await waitFor(() => expect(switchTenantRole).toHaveBeenCalledWith(2))
    await waitFor(() => {
      expect(screen.getByRole('link', { name: 'Attendance' })).toBeInTheDocument()
      expect(screen.queryByRole('link', { name: 'Finance' })).not.toBeInTheDocument()
    })
    expect(screen.getByRole('combobox', { name: 'Switch workspace role' })).toHaveValue('2')
  })

  it('keeps the current role when the API rejects a switch', async () => {
    vi.mocked(switchTenantRole).mockRejectedValue(new Error('Role assignment is no longer active'))
    renderTenantLayout()

    fireEvent.change(screen.getByRole('combobox', { name: 'Switch workspace role' }), {
      target: { value: '2' },
    })

    expect(await screen.findByRole('alert')).toHaveTextContent('Role assignment is no longer active')
    expect(screen.getByRole('link', { name: 'Finance' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Attendance' })).not.toBeInTheDocument()
  })
})
