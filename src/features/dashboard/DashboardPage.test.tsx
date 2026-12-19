import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useEffect } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { TenantAuthProvider, useTenantAuth } from '../../shared/auth/AuthProviders'
import { platformTokenStore, tenantTokenStore } from '../../shared/auth/token-store'
import { getMembers } from '../members/members-api'
import {
  getBranches,
  getDepartments,
} from '../organization-structure/organization-structure-api'
import {
  createEvent,
  getAttendanceSummary,
  getBranchOverview,
  getEvent,
  getEventsReport,
  getFinanceSummary,
  getMembershipReport,
} from './dashboard-api'
import { DashboardPage } from './DashboardPage'

vi.mock('../members/members-api', () => ({
  getMembers: vi.fn(),
  membersQueryKey: ['tenant-members'],
}))

vi.mock('../organization-structure/organization-structure-api', () => ({
  getBranches: vi.fn(),
  getDepartments: vi.fn(),
  structureQueryKey: ['organization-structure'],
}))

vi.mock('./dashboard-api', () => ({
  createEvent: vi.fn(),
  dashboardQueryKey: ['organization-dashboard'],
  getAttendanceSummary: vi.fn(),
  getBranchOverview: vi.fn(),
  getEvent: vi.fn(),
  getEventsReport: vi.fn(),
  getFinanceSummary: vi.fn(),
  getMembershipReport: vi.fn(),
}))

const branches = [
  {
    branch_id: 'branch-1',
    name: 'Central',
    slug: 'central',
    address: null,
    location: null,
    region_id: 'region-1',
    status: 'active',
  },
  {
    branch_id: 'branch-2',
    name: 'North',
    slug: 'north',
    address: null,
    location: null,
    region_id: null,
    status: 'active',
  },
]

const membershipReport = {
  start_date: '2025-11-16',
  end_date: '2026-11-16',
  total_members: 50,
  active_members: 40,
  inactive_members: 10,
  new_in_range: 5,
  join_trend: [
    { month: '2026-10', new_members: 2 },
    { month: '2026-11', new_members: 3 },
  ],
  status_distribution: [
    { status: 'active', count: 40 },
    { status: 'inactive', count: 10 },
  ],
  top_departments: [{ department_name: 'Choir', member_count: 7 }],
}

const eventsReport = {
  total_events: 2,
  upcoming_events_count: 1,
  past_events_count: 1,
  upcoming_events: [{
    event_id: 'event-1',
    title: 'Sunday service',
    event_date: '2026-12-01',
    location: 'Main hall',
    description: 'Community gathering',
    type: 'Service',
    status: 'scheduled',
  }],
  past_events: [],
  event_attendance_summary: [],
}

function setDefaultResponses() {
  vi.mocked(getBranches).mockResolvedValue(branches)
  vi.mocked(getDepartments).mockResolvedValue([
    {
      department_id: 'department-1',
      name: 'Choir',
      description: null,
      leader_id: null,
      leader_member_id: null,
      status: 'active',
    },
    {
      department_id: 'department-2',
      name: 'Outreach',
      description: null,
      leader_id: null,
      leader_member_id: null,
      status: 'active',
    },
  ])
  vi.mocked(getMembers).mockImplementation(async (filters) => ({
    members: [],
    pagination: {
      page: filters.page,
      limit: filters.limit,
      total: filters.status === 'active' ? 40 : 50,
      pages: 1,
    },
  }))
  vi.mocked(getMembershipReport).mockResolvedValue(membershipReport)
  vi.mocked(getBranchOverview).mockResolvedValue({
    total_fellowships: 2,
    active_fellowships: 2,
    total_members: 50,
    total_attendance: 16,
    upcoming_events: 1,
    branches: [
      {
        branch_id: 'branch-1',
        name: 'Central',
        status: 'active',
        member_count: 30,
        upcoming_events_count: 1,
        attendance_count: 10,
      },
      {
        branch_id: 'branch-2',
        name: 'North',
        status: 'active',
        member_count: 20,
        upcoming_events_count: 0,
        attendance_count: 6,
      },
    ],
    regional_breakdown: [{ region_id: 'region-1', name: 'Central region', branch_count: 1 }],
    total_regions_count: 1,
    unassigned_branches_count: 1,
  })
  vi.mocked(getEventsReport).mockResolvedValue(eventsReport)
  vi.mocked(getEvent).mockResolvedValue(eventsReport.upcoming_events[0]!)
  vi.mocked(getAttendanceSummary).mockResolvedValue({
    present: 6,
    absent: 2,
    excused: 0,
    total: 8,
    attendance_rate: 75,
  })
  vi.mocked(getFinanceSummary).mockResolvedValue({
    total_income: 1500,
    total_expense: 250,
    balance: 1250,
  })
  vi.mocked(createEvent).mockResolvedValue(undefined)
}

function renderDashboard(role = 'super_admin') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return render(
    <QueryClientProvider client={queryClient}>
      <TenantAuthProvider>
        <SetTenantUser role={role} />
        <MemoryRouter>
          <DashboardPage />
        </MemoryRouter>
      </TenantAuthProvider>
    </QueryClientProvider>,
  )
}

function SetTenantUser({ role }: { role: string }) {
  const { setUser } = useTenantAuth()
  useEffect(() => {
    const organizationPermissions = [
      'members.view',
      'members.create',
      'members.update',
      'members.followups.view',
      'events.view',
      'events.create',
      'events.checkin',
      'attendance.view',
      'attendance.create',
      'attendance.mark',
      'finance.view',
      'finance.transaction.create',
      'finance.account.manage',
      'budget.review',
      'budget.approve',
      'network.overview',
      'reports.view',
      'branches.view',
      'departments.view',
      'regions.view',
    ]
    const branchPermissions = [
      'members.view',
      'members.create',
      'members.followups.view',
      'attendance.mark',
      'events.checkin',
    ]
    const financePermissions = ['finance.view', 'finance.transaction.create', 'finance.account.manage']
    setUser({
      role,
      name: 'Amina Yusuf',
      organization: { name: 'Gatherly Demo Organization' },
      permissions: role === 'department_leader'
        ? branchPermissions
        : role === 'finance_officer'
          ? financePermissions
          : organizationPermissions,
      active_assignment: {
        assignment_id: 1,
        role_key: role,
        role_name: role,
        dashboard_key: role === 'finance_officer' ? 'finance' : role === 'department_leader' ? 'department' : 'admin',
        scope_type: role === 'department_leader' || role === 'finance_officer' ? 'branch' : 'tenant',
        scope_id: role === 'department_leader' || role === 'finance_officer' ? 'branch-1' : '',
      },
    })
  }, [role, setUser])
  return null
}

function getMetricCard(title: string): HTMLElement {
  const card = screen.getAllByText(title)[0]?.closest('article')
  if (!card) throw new Error(`The ${title} metric card was not rendered.`)
  return card
}

afterEach(() => {
  vi.restoreAllMocks()
  tenantTokenStore.clear()
  platformTokenStore.clear()
})

describe('organization dashboard', () => {
  it('renders actual KPI, membership, branch, event, attendance, and permitted finance data', async () => {
    setDefaultResponses()
    renderDashboard()

    expect(await screen.findByRole('heading', { name: 'Administration dashboard · GDO' })).toBeInTheDocument()
    expect(screen.getByText(/Gatherly Demo Organization/)).toBeInTheDocument()
    expect(await within(getMetricCard('Total members')).findByText('50')).toBeInTheDocument()
    expect(within(getMetricCard('Active members')).getByText('40')).toBeInTheDocument()
    expect(within(getMetricCard('Accessible branches')).getByText('2')).toBeInTheDocument()
    expect(within(getMetricCard('Departments')).getByText('2')).toBeInTheDocument()
    expect(within(getMetricCard('Future-dated events')).getByText('1')).toBeInTheDocument()
    expect(await screen.findByText('Sunday service')).toBeInTheDocument()
    expect(screen.getByText('Main hall')).toBeInTheDocument()
    expect(screen.getByText('Choir')).toBeInTheDocument()
    expect(screen.getByText('Attendance rate')).toBeInTheDocument()
    expect(screen.getByText('Recorded income')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Manage members' })).toHaveAttribute('href', '/app/members')
    expect(getMembershipReport).toHaveBeenCalledWith(
      expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
      expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
    )
  })

  it('applies branch selection to member and financial API requests', async () => {
    setDefaultResponses()
    const user = userEvent.setup()
    renderDashboard()

    const branchFilter = await screen.findByRole('combobox', { name: 'Dashboard branch' })
    await screen.findByRole('option', { name: 'Central' })
    await waitFor(() => expect(branchFilter).not.toBeDisabled())
    await user.selectOptions(branchFilter, 'branch-1')

    await waitFor(() => {
      expect(getMembers).toHaveBeenCalledWith(
        expect.objectContaining({ branchId: 'branch-1', status: 'all' }),
      )
      expect(getFinanceSummary).toHaveBeenCalledWith('branch-1')
    })
    expect(screen.getByText('Branch view: Central')).toBeInTheDocument()
    expect(screen.getByText(/Membership trends are available for the whole organization/)).toBeInTheDocument()
  })

  it('sends date-range changes to the report endpoint', async () => {
    setDefaultResponses()
    renderDashboard()

    const startDate = await screen.findByLabelText('Membership trend start date')
    fireEvent.change(startDate, { target: { value: '2026-01-01' } })
    await waitFor(() => {
      expect(getMembershipReport).toHaveBeenCalledWith(
        '2026-01-01',
        expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
      )
    })
  })

  it('marks an invalid membership date range accessibly and skips the report request', async () => {
    setDefaultResponses()
    renderDashboard()

    const startDate = await screen.findByLabelText('Membership trend start date')
    const endDate = screen.getByLabelText('Membership trend end date')
    await waitFor(() => expect(getMembershipReport).toHaveBeenCalled())
    vi.mocked(getMembershipReport).mockClear()

    fireEvent.change(startDate, { target: { value: '2026-12-20' } })
    fireEvent.change(endDate, { target: { value: '2026-12-01' } })

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The start date must be on or before the end date.',
    )
    expect(startDate).toHaveAttribute('aria-invalid', 'true')
    expect(endDate).toHaveAttribute('aria-invalid', 'true')
    expect(startDate).toHaveAttribute('aria-describedby', 'dashboard-date-range-error')
    expect(endDate).toHaveAttribute('aria-describedby', 'dashboard-date-range-error')
    expect(getMembershipReport).not.toHaveBeenCalled()
  })

  it('keeps other dashboard sections available when membership analytics fail', async () => {
    setDefaultResponses()
    vi.mocked(getMembershipReport).mockRejectedValue(new Error('Membership report unavailable'))
    renderDashboard()

    expect(await screen.findByText('Membership report unavailable')).toBeInTheDocument()
    expect(await screen.findByText('Sunday service')).toBeInTheDocument()
    expect(within(getMetricCard('Total members')).getByText('50')).toBeInTheDocument()
  })

  it('shows explicit empty states and real zero event counts for empty reports', async () => {
    setDefaultResponses()
    vi.mocked(getMembers).mockImplementation(async (filters) => ({
      members: [],
      pagination: { page: filters.page, limit: filters.limit, total: 0, pages: 0 },
    }))
    vi.mocked(getMembershipReport).mockResolvedValue({
      ...membershipReport,
      total_members: 0,
      active_members: 0,
      inactive_members: 0,
      new_in_range: 0,
      join_trend: [],
      status_distribution: [],
      top_departments: [],
    })
    vi.mocked(getEventsReport).mockResolvedValue({
      total_events: 0,
      upcoming_events_count: 0,
      past_events_count: 0,
      upcoming_events: [],
      past_events: [],
      event_attendance_summary: [],
    })
    renderDashboard()

    expect(await screen.findByText('No upcoming events')).toBeInTheDocument()
    expect(await screen.findByText('No membership trend data')).toBeInTheDocument()
    expect(within(getMetricCard('Future-dated events')).getByText('0')).toBeInTheDocument()
    expect(within(getMetricCard('Total members')).getByText('0')).toBeInTheDocument()
  })

  it('does not request or display finance data to a role without finance permission', async () => {
    setDefaultResponses()
    renderDashboard('department_leader')

    expect(await screen.findByText('Total members')).toBeInTheDocument()
    expect(getFinanceSummary).not.toHaveBeenCalled()
    expect(screen.queryByRole('region', { name: 'Financial overview' })).not.toBeInTheDocument()
  })

  it('uses the finance dashboard template and skips unrelated member and event data', async () => {
    setDefaultResponses()
    renderDashboard('finance_officer')

    expect(await screen.findByRole('heading', { name: 'Finance dashboard · GDO' })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Financial overview' })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Membership analytics' })).not.toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Upcoming events' })).not.toBeInTheDocument()
    expect(getMembers).not.toHaveBeenCalled()
    expect(getMembershipReport).not.toHaveBeenCalled()
    expect(getEventsReport).not.toHaveBeenCalled()
    await waitFor(() => expect(getFinanceSummary).toHaveBeenCalledWith('branch-1'))
  })

  it('shows a real zero and retries a failed KPI instead of presenting a failed value as zero', async () => {
    setDefaultResponses()
    let failTotalOnce = true
    vi.mocked(getMembers).mockImplementation(async (filters) => {
      if (filters.status === 'all' && failTotalOnce) {
        failTotalOnce = false
        throw new Error('Member totals temporarily unavailable')
      }
      return {
        members: [],
        pagination: {
          page: filters.page,
          limit: filters.limit,
          total: filters.status === 'active' ? 0 : 7,
          pages: 1,
        },
      }
    })
    const user = userEvent.setup()
    renderDashboard()

    const card = await screen.findByText('Member totals temporarily unavailable')
    const totalCard = card.closest('article')
    if (!totalCard) throw new Error('The total-member card was not rendered.')
    await user.click(within(totalCard).getByRole('button', { name: 'Retry' }))
    await waitFor(() => {
      expect(within(totalCard).getByText('7')).toBeInTheDocument()
      expect(within(getMetricCard('Active members')).getByText('0')).toBeInTheDocument()
    })
  })

  it('opens event details using the event show endpoint', async () => {
    setDefaultResponses()
    const user = userEvent.setup()
    renderDashboard()

    await user.click(await screen.findByRole('button', { name: 'View details' }))
    expect(await screen.findByText('Community gathering')).toBeInTheDocument()
    expect(getEvent).toHaveBeenCalledWith('event-1')
  })

  it('creates an event through the supported API and prevents duplicate submission while pending', async () => {
    setDefaultResponses()
    let finishCreate: (() => void) | undefined
    vi.mocked(createEvent).mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          finishCreate = resolve
        }),
    )
    const user = userEvent.setup()
    renderDashboard()

    await user.click(await screen.findByRole('button', { name: 'Create event' }))
    await user.type(screen.getByLabelText('Event title'), 'Community gathering')
    fireEvent.change(screen.getByLabelText('Date and time'), {
      target: { value: '2026-12-01T10:00' },
    })
    await user.click(screen.getByRole('button', { name: 'Schedule event' }))
    expect(await screen.findByRole('button', { name: 'Scheduling…' })).toBeDisabled()
    expect(createEvent).toHaveBeenCalledTimes(1)
    expect(vi.mocked(createEvent).mock.calls[0]?.[0]).toMatchObject({
      title: 'Community gathering',
      event_date: '2026-12-01T10:00',
    })

    finishCreate?.()
    expect(await screen.findByRole('status')).toHaveTextContent('The event was scheduled successfully.')
  })

  it('disables tenant-wide date analytics for branch-scoped users', async () => {
    setDefaultResponses()
    renderDashboard('department_leader')

    expect(await screen.findByText('Branch view: Central')).toBeInTheDocument()
    expect(screen.getByLabelText('Membership trend start date')).toBeDisabled()
    expect(getMembershipReport).not.toHaveBeenCalled()
    expect(getEventsReport).not.toHaveBeenCalled()
    expect(getAttendanceSummary).not.toHaveBeenCalled()
  })
})
