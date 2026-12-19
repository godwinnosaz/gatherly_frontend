import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { useEffect } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { TenantAuthProvider, PlatformAuthProvider, useTenantAuth } from '../../shared/auth/AuthProviders'
import { getBranches, getRegions } from '../organization-structure/organization-structure-api'
import {
  createTenantRole,
  getTenantRoleAssignments,
  getTenantRoleCatalog,
  inviteTenantRole,
} from './roles-api'
import { RolesManagementPage } from './RolesManagementPage'

vi.mock('./roles-api', () => ({
  createTenantRole: vi.fn(),
  getTenantRoleAssignments: vi.fn(),
  getTenantRoleCatalog: vi.fn(),
  inviteTenantRole: vi.fn(),
  revokeTenantRole: vi.fn(),
  updateTenantRolePermissions: vi.fn(),
}))

vi.mock('../organization-structure/organization-structure-api', () => ({
  getBranches: vi.fn(),
  getRegions: vi.fn(),
}))

function SetSuperAdmin() {
  const { setUser } = useTenantAuth()
  useEffect(() => {
    setUser({
      role: 'super_admin',
      name: 'Church Super Admin',
      permissions: ['roles.manage'],
    })
  }, [setUser])
  return null
}

function renderPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={queryClient}>
      <TenantAuthProvider>
        <PlatformAuthProvider>
          <SetSuperAdmin />
          <RolesManagementPage />
        </PlatformAuthProvider>
      </TenantAuthProvider>
    </QueryClientProvider>,
  )
}

const roleCatalog = {
  roles: [
    {
      role_id: 1,
      role_key: 'super_admin',
      name: 'Super Admin',
      description: null,
      dashboard_key: 'admin',
      is_system: 1,
      is_active: 1,
      assigned_users: 1,
      permissions: ['roles.manage'],
    },
    {
      role_id: 2,
      role_key: 'member',
      name: 'Member',
      description: null,
      dashboard_key: 'member',
      is_system: 1,
      is_active: 1,
      assigned_users: 4,
      permissions: ['members.create'],
    },
  ],
  permissions: [
    { permission_key: 'members.create', resource: 'members', action: 'create', description: 'Create member records' },
    { permission_key: 'attendance.mark', resource: 'attendance', action: 'mark', description: 'Mark attendance' },
  ],
}

describe('roles management page', () => {
  it('creates a custom role using the selected permission bundle', async () => {
    vi.mocked(getTenantRoleCatalog).mockResolvedValue(roleCatalog)
    vi.mocked(getTenantRoleAssignments).mockResolvedValue([])
    vi.mocked(getBranches).mockResolvedValue([])
    vi.mocked(getRegions).mockResolvedValue([])
    vi.mocked(createTenantRole).mockResolvedValue(55)

    renderPage()
    await screen.findByText('Organization roles')
    fireEvent.change(screen.getByLabelText('Role name'), { target: { value: 'Welcome Team' } })
    const memberPermissionCheckboxes = screen.getAllByRole('checkbox', { name: /members\.create/i })
    fireEvent.click(memberPermissionCheckboxes[memberPermissionCheckboxes.length - 1]!)
    fireEvent.click(screen.getByRole('button', { name: 'Create role' }))

    await waitFor(() => expect(createTenantRole).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Welcome Team',
        description: '',
        dashboard_key: 'general',
        permissions: ['members.create'],
      }),
      expect.anything(),
    ))
    expect(await screen.findByRole('status')).toHaveTextContent('The role was created.')
  })

  it('creates a regional invitation and defaults to a least-privilege role', async () => {
    vi.mocked(getTenantRoleCatalog).mockResolvedValue(roleCatalog)
    vi.mocked(getTenantRoleAssignments).mockResolvedValue([])
    vi.mocked(getBranches).mockResolvedValue([])
    vi.mocked(getRegions).mockResolvedValue([
      { region_id: 'region-1', name: 'North Region', code: 'N', description: null, status: 'active' },
    ])
    vi.mocked(inviteTenantRole).mockResolvedValue({ email_sent: true })

    renderPage()
    await screen.findByText('Organization roles')
    expect(screen.getByLabelText('Role')).toHaveValue('2')
    fireEvent.change(screen.getByLabelText('Email address'), {
      target: { value: 'supervisor@example.org' },
    })
    fireEvent.change(screen.getByLabelText('Access scope'), { target: { value: 'region' } })
    fireEvent.change(await screen.findByLabelText('Region'), { target: { value: 'region-1' } })
    fireEvent.click(screen.getByRole('button', { name: 'Assign or invite' }))

    await waitFor(() => expect(inviteTenantRole).toHaveBeenCalledWith({
      email: 'supervisor@example.org',
      first_name: undefined,
      role_id: 2,
      scope_type: 'region',
      scope_id: 'region-1',
    }))
    expect(await screen.findByRole('status')).toHaveTextContent('The invitation was created and the email was sent.')
  })
})
