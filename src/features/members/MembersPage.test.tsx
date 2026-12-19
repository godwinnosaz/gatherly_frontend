import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useEffect } from 'react'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { TenantAuthProvider, useTenantAuth } from '../../shared/auth/AuthProviders'
import { createTenantTestUser } from '../../test/tenant-user'
import {
  assignMemberToBranch,
  createMember,
  getMember,
  getMemberBranches,
  getMemberDepartments,
  getMembers,
  removeMemberFromBranch,
  updateMember,
  type MemberPage,
  type MemberRecord,
} from './members-api'
import { MembersPage } from './MembersPage'

vi.mock('./members-api', () => ({
  assignMemberToBranch: vi.fn(),
  createMember: vi.fn(),
  getMember: vi.fn(),
  getMemberBranches: vi.fn(),
  getMemberDepartments: vi.fn(),
  getMembers: vi.fn(),
  membersQueryKey: ['tenant-members'],
  MemberWorkflowError: class MemberWorkflowError extends Error {
    memberCreated: boolean
    memberId: string | null
    constructor(message: string, memberCreated: boolean, memberId: string | null = null) {
      super(message)
      this.memberCreated = memberCreated
      this.memberId = memberId
    }
  },
  removeMemberFromBranch: vi.fn(),
  updateMember: vi.fn(),
}))

const member: MemberRecord = {
  member_id: 'member-1',
  first_name: 'Ada',
  last_name: 'Lovelace',
  email: 'ada@example.com',
  phone: '+2348000000000',
  status: 'active',
  user_id: null,
  date_of_birth: '1990-01-02',
  branches: [
    {
      branch_id: 'branch-1',
      branch_name: 'Central',
      is_primary: 1,
      membership_status: 'active',
    },
  ],
  departments: [
    {
      department_id: 'department-1',
      name: 'Worship',
      role: 'member',
    },
  ],
}

function memberPage(overrides: Partial<MemberPage> = {}): MemberPage {
  return {
    members: [member],
    pagination: { page: 1, limit: 25, total: 26, pages: 2 },
    ...overrides,
  }
}

function renderMembers(role = 'super_admin') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  const router = createMemoryRouter(
    [{ path: '/app/members', element: <MembersPage /> }],
    { initialEntries: ['/app/members'] },
  )
  return render(
    <QueryClientProvider client={queryClient}>
      <TenantAuthProvider>
        <SetTenantRole role={role} />
        <RouterProvider router={router} />
      </TenantAuthProvider>
    </QueryClientProvider>,
  )
}

function SetTenantRole({ role }: { role: string }) {
  const { setUser } = useTenantAuth()
  useEffect(() => {
    setUser(createTenantTestUser(role))
  }, [role, setUser])
  return null
}

function setDefaultQueries(data: MemberPage = memberPage()) {
  vi.mocked(getMemberBranches).mockResolvedValue([
    { branch_id: 'branch-1', name: 'Central', status: 'active' },
    { branch_id: 'branch-2', name: 'North', status: 'active' },
  ])
  vi.mocked(getMemberDepartments).mockResolvedValue([
    { department_id: 'department-1', name: 'Worship', status: 'active' },
  ])
  vi.mocked(getMembers).mockResolvedValue(data)
  vi.mocked(getMember).mockResolvedValue(member)
  vi.mocked(createMember).mockResolvedValue(member)
  vi.mocked(updateMember).mockResolvedValue(undefined)
  vi.mocked(assignMemberToBranch).mockResolvedValue(undefined)
  vi.mocked(removeMemberFromBranch).mockResolvedValue(undefined)
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('member management', () => {
  it('uses server-side filters and pagination while showing real directory data', async () => {
    setDefaultQueries()
    const user = userEvent.setup()
    renderMembers()

    expect((await screen.findAllByText('Ada Lovelace')).length).toBeGreaterThan(0)
    expect(screen.getAllByText('Central').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Worship').length).toBeGreaterThan(0)
    expect(screen.getByText('Showing 1–25 of 26')).toBeInTheDocument()
    await user.type(screen.getByRole('textbox', { name: 'Search members' }), 'Ada')
    await waitFor(() => {
      expect(getMembers).toHaveBeenCalledWith(
        expect.objectContaining({ search: 'Ada', page: 1, limit: 25 }),
      )
    })
    await user.selectOptions(screen.getByLabelText('Status'), 'active')
    await user.selectOptions(screen.getByLabelText('Branch'), 'branch-2')
    await waitFor(() => {
      expect(getMembers).toHaveBeenCalledWith(
        expect.objectContaining({ status: 'active', branchId: 'branch-2' }),
      )
    })

    await user.click(screen.getByRole('button', { name: 'Next' }))
    await waitFor(() => {
      expect(getMembers).toHaveBeenCalledWith(
        expect.objectContaining({ page: 2, status: 'active', branchId: 'branch-2' }),
      )
    })
  })

  it('requires an email for creation and locks duplicate submissions', async () => {
    setDefaultQueries(memberPage({ members: [], pagination: { page: 1, limit: 25, total: 0, pages: 1 } }))
    let finishCreate: ((result: MemberRecord) => void) | undefined
    vi.mocked(createMember).mockImplementation(
      () =>
        new Promise<MemberRecord>((resolve) => {
          finishCreate = resolve
        }),
    )
    const user = userEvent.setup()
    renderMembers()
    await user.click(await screen.findByRole('button', { name: 'Add member' }))
    await user.type(screen.getByLabelText('First name'), 'Ada')
    await user.click(screen.getByRole('button', { name: 'Create member' }))
    expect(await screen.findByText('Enter an email address to create a member.')).toBeInTheDocument()
    expect(createMember).not.toHaveBeenCalled()

    await user.type(screen.getByRole('textbox', { name: /Email/ }), 'ada@example.com')
    await user.click(screen.getByRole('button', { name: 'Create member' }))
    expect(await screen.findByRole('button', { name: 'Saving…' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Saving…' }))
    expect(createMember).toHaveBeenCalledTimes(1)
    expect(vi.mocked(createMember).mock.calls[0]?.[0]).toMatchObject({
      first_name: 'Ada',
      email: 'ada@example.com',
      branchId: '',
      departmentId: '',
    })

    finishCreate?.(member)
    expect(await screen.findByRole('status')).toHaveTextContent('Ada Lovelace was added.')
  })

  it('shows a privacy-safe notice when contact information matches another tenant', async () => {
    setDefaultQueries(memberPage({ members: [], pagination: { page: 1, limit: 25, total: 0, pages: 1 } }))
    vi.mocked(createMember).mockResolvedValue({
      ...member,
      cross_tenant_contact_match: true,
    })
    const user = userEvent.setup()
    renderMembers()
    await user.click(await screen.findByRole('button', { name: 'Add member' }))
    await user.type(screen.getByLabelText('First name'), 'Ada')
    await user.type(screen.getByRole('textbox', { name: /Email/ }), 'ada@example.com')
    await user.click(screen.getByRole('button', { name: 'Create member' }))

    expect(await screen.findByRole('status')).toHaveTextContent(
      'Matching contact information was found elsewhere on Gatherly; other organization details remain private.',
    )
    expect(screen.queryByText(/organization name|tenant ID|membership history/i)).not.toBeInTheDocument()
  })

  it('shows profile associations and archives through the supported status update', async () => {
    setDefaultQueries()
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true)
    const user = userEvent.setup()
    renderMembers()

    const [viewProfileButton] = await screen.findAllByRole('button', { name: 'View profile' })
    if (!viewProfileButton) throw new Error('Member profile action was not rendered.')
    await user.click(viewProfileButton)
    expect(await screen.findByRole('heading', { name: 'Ada Lovelace' })).toBeInTheDocument()
    const profile = screen.getByRole('region', { name: 'Member profile' })
    expect(within(profile).getByText('Central')).toBeInTheDocument()
    expect(within(profile).getByText('Worship')).toBeInTheDocument()
    expect(screen.getByText('No login account linked')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Edit profile' }))
    await user.clear(screen.getByLabelText('First name'))
    await user.type(screen.getByLabelText('First name'), 'Ada Byron')
    await user.selectOptions(screen.getByLabelText('Membership status'), 'archived')
    await user.click(screen.getByRole('button', { name: 'Save changes' }))

    await waitFor(() => {
      expect(updateMember).toHaveBeenCalledWith(
        'member-1',
        expect.objectContaining({
          first_name: 'Ada Byron',
          status: 'archived',
          department_id: 'department-1',
        }),
        '',
      )
    })
    expect(confirm).toHaveBeenCalled()
    expect(await screen.findByRole('status')).toHaveTextContent('Ada Lovelace was updated.')
  })

  it('resolves a branch context for branch-scoped users before loading members', async () => {
    setDefaultQueries()
    renderMembers('fellowship_admin')

    await waitFor(() => {
      expect(getMembers).toHaveBeenCalledWith(
        expect.objectContaining({ branchId: 'branch-1' }),
      )
    })
    expect(screen.getByLabelText('Branch')).toBeDisabled()
  })

  it('shows API errors instead of rendering a successful empty state', async () => {
    setDefaultQueries()
    vi.mocked(getMembers).mockRejectedValue(new Error('Member service unavailable'))
    renderMembers()

    expect(await screen.findByRole('alert')).toHaveTextContent('Member service unavailable')
    expect(screen.queryByText('No members found')).not.toBeInTheDocument()
  })
})
