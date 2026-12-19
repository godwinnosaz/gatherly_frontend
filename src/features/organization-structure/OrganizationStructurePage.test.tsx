import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useEffect } from 'react'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { TenantAuthProvider, useTenantAuth } from '../../shared/auth/AuthProviders'
import { createTenantTestUser } from '../../test/tenant-user'
import {
  getBranches,
  getDepartments,
  getMembers,
  getRegions,
  runStructureMutation,
} from './organization-structure-api'
import { OrganizationStructurePage } from './OrganizationStructurePage'

vi.mock('./organization-structure-api', () => ({
  getBranch: vi.fn(),
  getBranchUsers: vi.fn(),
  getBranches: vi.fn(),
  getDepartments: vi.fn(),
  getMembers: vi.fn(),
  getRegion: vi.fn(),
  getRegions: vi.fn(),
  getRegionSupervisors: vi.fn(),
  runStructureMutation: vi.fn(),
  structureQueryKey: ['organization-structure'],
}))

afterEach(() => {
  vi.resetAllMocks()
})

function renderStructure(path = '/app/structure/branches') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  const router = createMemoryRouter(
    [{ path: '/app/structure/*', element: <OrganizationStructurePage /> }],
    { initialEntries: [path] },
  )
  return render(
    <QueryClientProvider client={queryClient}>
      <TenantAuthProvider>
        <SetTenantRole />
        <RouterProvider router={router} />
      </TenantAuthProvider>
    </QueryClientProvider>,
  )
}

function SetTenantRole() {
  const { setUser } = useTenantAuth()
  useEffect(() => {
    setUser(createTenantTestUser('super_admin'))
  }, [setUser])
  return null
}

describe('organization structure pages', () => {
  it('renders real branch records and navigates to the structure sections', async () => {
    vi.mocked(getBranches).mockResolvedValue([
      {
        branch_id: 'branch-1',
        name: 'Central',
        slug: 'central',
        address: 'Main Road',
        location: 'Lagos',
        region_id: null,
        status: 'active',
      },
    ])
    vi.mocked(getRegions).mockResolvedValue([])
    vi.mocked(getDepartments).mockResolvedValue([])

    renderStructure()

    expect(await screen.findByText('Central')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /departments/i })).toHaveAttribute(
      'href',
      '/app/structure/departments',
    )
    expect(screen.getByRole('button', { name: 'Add branch' })).toBeInTheDocument()
  })

  it('prevents a duplicate department submission before sending a mutation', async () => {
    vi.mocked(getBranches).mockResolvedValue([])
    vi.mocked(getRegions).mockResolvedValue([])
    vi.mocked(getDepartments).mockResolvedValue([
      {
        department_id: 'department-1',
        name: 'Worship',
        description: null,
        leader_id: null,
        leader_member_id: null,
        status: 'active',
      },
    ])
    vi.mocked(getMembers).mockResolvedValue([])

    const user = userEvent.setup()
    renderStructure('/app/structure/departments')
    await user.click(await screen.findByRole('button', { name: 'Add department' }))
    await user.type(screen.getByLabelText('Department name'), 'worship')
    await user.click(screen.getByRole('button', { name: 'Save department' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'A department with this name already exists.',
    )
    expect(runStructureMutation).not.toHaveBeenCalled()
  })

  it('displays API mutation failures and keeps the editor open', async () => {
    vi.mocked(getBranches).mockResolvedValue([])
    vi.mocked(getRegions).mockResolvedValue([])
    vi.mocked(runStructureMutation).mockRejectedValue(new Error('Branch limit reached'))

    const user = userEvent.setup()
    renderStructure()
    await user.click(await screen.findByRole('button', { name: 'Add branch' }))
    await user.type(screen.getByLabelText('Branch name'), 'North')
    await user.click(screen.getByRole('button', { name: 'Create branch' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Branch limit reached')
    expect(screen.getByRole('heading', { name: 'Create branch' })).toBeInTheDocument()
    expect(vi.mocked(runStructureMutation).mock.calls[0]?.[0]).toEqual({
      type: 'create-branch',
      payload: {
        name: 'North',
        address: '',
        location: '',
        region_id: null,
      },
    })
  })
})
