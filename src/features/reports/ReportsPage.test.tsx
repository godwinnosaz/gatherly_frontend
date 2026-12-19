import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useEffect } from 'react'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { TenantAuthProvider, useTenantAuth } from '../../shared/auth/AuthProviders'
import { createTenantTestUser } from '../../test/tenant-user'
import {
  getAttendanceSummary,
  getBranchOverview,
  getEventsReport,
  getMembershipReport,
} from '../dashboard/dashboard-api'
import { getFollowUpAnalytics, getFollowUpCampaigns, type FollowUpAnalytics } from '../engagement/engagement-api'
import {
  getFinanceAccounts,
  getFinanceCategories,
  getFinanceReport,
  type FinanceReport,
} from '../finance/finance-api'
import { getBranches, getDepartments } from '../organization-structure/organization-structure-api'
import { getCommunicationUsage } from '../communications/communications-api'
import { buildFinanceMonthlyTrend, getDateAttendanceReport } from './reports-api'
import { ReportsPage } from './ReportsPage'

vi.mock('../dashboard/dashboard-api', () => ({
  dashboardQueryKey: ['organization-dashboard'],
  getAttendanceSummary: vi.fn(),
  getBranchOverview: vi.fn(),
  getEventsReport: vi.fn(),
  getMembershipReport: vi.fn(),
}))

vi.mock('../engagement/engagement-api', () => ({
  announcementsQueryKey: ['tenant-engagement', 'announcements'],
  followUpsQueryKey: ['tenant-engagement', 'follow-ups'],
  notificationsQueryKey: ['tenant-engagement', 'notifications'],
  getAnnouncements: vi.fn(),
  getFollowUpAnalytics: vi.fn(),
  getFollowUpCampaigns: vi.fn(),
  getNotifications: vi.fn(),
}))

vi.mock('../finance/finance-api', () => ({
  financeQueryKey: ['tenant-finance'],
  getFinanceAccounts: vi.fn(),
  getFinanceCategories: vi.fn(),
  getFinanceReport: vi.fn(),
}))

vi.mock('../organization-structure/organization-structure-api', () => ({
  structureQueryKey: ['organization-structure'],
  getBranches: vi.fn(),
  getDepartments: vi.fn(),
}))

vi.mock('../communications/communications-api', () => ({
  communicationUsageQueryKey: ['tenant-communications', 'usage'],
  communicationChannelsQueryKey: ['tenant-communications', 'channels'],
  smsHistoryQueryKey: ['tenant-communications', 'sms-history'],
  getCommunicationChannels: vi.fn(),
  getCommunicationUsage: vi.fn(),
  getSmsHistory: vi.fn(),
}))

vi.mock('./reports-api', () => ({
  dateAttendanceQueryKey: ['tenant-reports', 'attendance'],
  followUpAnalyticsQueryKey: ['tenant-reports', 'follow-up-analytics'],
  buildFinanceMonthlyTrend: vi.fn(),
  getDateAttendanceReport: vi.fn(),
  buildCsv: vi.fn(),
  downloadCsv: vi.fn(),
}))

const financeReport: FinanceReport = {
  start_date: '2026-10-01',
  end_date: '2026-10-31',
  total_income: '15000.25',
  total_expense: '2500.10',
  balance: '12500.15',
  income_by_category: [{ category_name: 'Offering', total: '15000.25' }],
  expense_by_category: [{ category_name: 'Utilities', total: '2500.10' }],
  transactions: [{
    transaction_id: 'transaction-1',
    type: 'income',
    amount: '15000.25',
    category_id: 'income-1',
    category_name: 'Offering',
    account_id: 'account-1',
    account_name: 'Main account',
    transaction_date: '2026-10-12',
    description: 'Offering',
    reference_number: null,
    status: 'completed',
  }],
  account_breakdown: [{
    account_id: 'account-1',
    account_name: 'Main account',
    account_type: 'main',
    opening_balance: '0.00',
    current_balance: '12500.15',
    status: 'active',
    department_id: null,
  }],
}

const followUpAnalytics: FollowUpAnalytics = {
  total_executions: 8,
  scheduled: 1,
  processing: 0,
  sent: 1,
  delivered: 5,
  failed: 1,
  cancelled: 0,
  skipped: 0,
  retry_count: 2,
  delivery_rate: 71.43,
  failure_rate: 14.29,
}

function renderReports(role = 'super_admin') {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const router = createMemoryRouter(
    [{ path: '/app/reports', element: <ReportsPage /> }],
    { initialEntries: ['/app/reports'] },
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
  useEffect(() => setUser(createTenantTestUser(role, { user_id: 'user-1' })), [role, setUser])
  return null
}

function setDefaultResponses() {
  vi.mocked(buildFinanceMonthlyTrend).mockReturnValue({
    points: [{
      month: '2026-10',
      income: '15000.25',
      expense: '0.00',
      incomeWidthPercent: 100,
      expenseWidthPercent: 0,
    }],
  })
  vi.mocked(getMembershipReport).mockResolvedValue({
    start_date: '2025-11-16',
    end_date: '2026-11-16',
    total_members: 50,
    active_members: 40,
    inactive_members: 10,
    new_in_range: 5,
    join_trend: [{ month: '2026-10', new_members: 5 }],
    status_distribution: [{ status: 'active', count: 40 }, { status: 'inactive', count: 10 }],
    top_departments: [{ department_name: 'Choir', member_count: 12 }],
  })
  vi.mocked(getAttendanceSummary).mockResolvedValue({
    present: 6,
    absent: 2,
    excused: 0,
    total: 8,
    attendance_rate: 75,
  })
  vi.mocked(getDateAttendanceReport).mockResolvedValue({
    start_date: '2026-10-01',
    end_date: '2026-10-31',
    total_present: 18,
    total_absent: 5,
    total_excused: 2,
    attendance_rate: 72,
  })
  vi.mocked(getEventsReport).mockResolvedValue({
    total_events: 8,
    upcoming_events_count: 3,
    past_events_count: 5,
    upcoming_events: [],
    past_events: [],
    event_attendance_summary: [{
      event_id: 'event-1',
      event_title: 'Autumn gathering',
      event_date: '2026-10-12',
      session_title: 'Morning',
      present_count: 18,
      total_records: 25,
      attendance_rate: 72,
    }],
  })
  vi.mocked(getBranchOverview).mockResolvedValue({
    total_fellowships: 1,
    active_fellowships: 1,
    total_members: 50,
    total_attendance: 18,
    upcoming_events: 3,
    branches: [{
      branch_id: 'branch-1',
      name: 'Central',
      status: 'active',
      member_count: 50,
      upcoming_events_count: 3,
      attendance_count: 18,
    }],
    regional_breakdown: [],
    total_regions_count: 0,
    unassigned_branches_count: 0,
  })
  vi.mocked(getBranches).mockResolvedValue([{
    branch_id: 'branch-1',
    name: 'Central',
    slug: 'central',
    address: null,
    location: null,
    region_id: null,
    status: 'active',
  }])
  vi.mocked(getDepartments).mockResolvedValue([{
    department_id: 'department-1',
    name: 'Choir',
    description: null,
    leader_id: null,
    leader_member_id: null,
    status: 'active',
  }])
  vi.mocked(getFinanceCategories).mockResolvedValue({
    income: [{
      category_id: 'income-1',
      name: 'Offering',
      type: 'income',
      description: null,
      status: 'active',
      is_default: false,
    }],
    expense: [{
      category_id: 'expense-1',
      name: 'Utilities',
      type: 'expense',
      description: null,
      status: 'active',
      is_default: false,
    }],
  })
  vi.mocked(getFinanceAccounts).mockResolvedValue([financeReport.account_breakdown[0]!])
  vi.mocked(getFinanceReport).mockResolvedValue(financeReport)
  vi.mocked(getFollowUpCampaigns).mockResolvedValue({
    campaigns: [{
      campaign_id: 'campaign-1',
      branch_id: 'branch-1',
      name: 'Welcome series',
      description: null,
      audience_type: 'selected',
      status: 'active',
      channel: 'email',
      trigger_type: 'new_member',
      trigger_config: {},
      schedule_type: 'immediate',
      scheduled_at: null,
      timezone: 'UTC',
      created_at: '2026-10-01 10:00:00',
      steps_count: 1,
      executions_count: 8,
      last_activity_at: '2026-10-31 10:00:00',
      delivered_count: 5,
      failed_count: 1,
      delivery_rate: 71.43,
    }],
    pagination: { page: 1, limit: 25, total: 1, pages: 1 },
  })
  vi.mocked(getFollowUpAnalytics).mockResolvedValue(followUpAnalytics)
  vi.mocked(getCommunicationUsage).mockResolvedValue({
    tenant_id: 'tenant-1',
    period: '2026-11',
    billing_policy: {
      model: 'pay_as_you_go_invoicing',
      wallet_enabled: false,
      prepaid_credits: false,
      automatic_charges_authorized: false,
      statement_status: 'accrued_unbilled',
    },
    summary: {
      total_recipients: 8,
      total_estimated_cost_ngn: 150,
      total_actual_cost_ngn: 100,
      currency: 'NGN',
    },
    channels: [{
      channel: 'sms',
      total_dispatches: 2,
      total_recipients: 8,
      total_estimated_cost: 150,
      total_actual_cost: 100,
      failed_dispatches: 0,
    }],
    recent_records: [],
  })
}

afterEach(() => vi.clearAllMocks())

describe('reports and analytics', () => {
  it('renders only server-provided member metrics and requests the selected date range', async () => {
    setDefaultResponses()
    renderReports()

    expect(await screen.findByText('Currently active')).toBeInTheDocument()
    expect(screen.getByText('New registrations by month')).toBeInTheDocument()
    expect(screen.getByText('Current status distribution')).toBeInTheDocument()
    expect(getMembershipReport).toHaveBeenCalledWith(
      expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
      expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
    )
  })

  it('shows a loading state while the report request is pending', async () => {
    setDefaultResponses()
    vi.mocked(getMembershipReport).mockImplementation(() => new Promise((resolve) => {
      window.setTimeout(() => resolve({
        start_date: '2025-11-16',
        end_date: '2026-11-16',
        total_members: 50,
        active_members: 40,
        inactive_members: 10,
        new_in_range: 5,
        join_trend: [],
        status_distribution: [],
        top_departments: [],
      }), 50)
    }))
    renderReports()

    expect(await screen.findByText('Loading member analytics')).toBeInTheDocument()
    expect(await screen.findByText('New registrations by month')).toBeInTheDocument()
  })

  it('does not request a report for an invalid date range', async () => {
    setDefaultResponses()
    renderReports()
    await screen.findByText('Currently active')
    vi.mocked(getMembershipReport).mockClear()

    fireEvent.change(screen.getByLabelText('Start date'), { target: { value: '2999-12-01' } })
    fireEvent.change(screen.getByLabelText('End date'), { target: { value: '2999-11-01' } })
    expect(await screen.findByRole('alert')).toHaveTextContent('Choose a valid date range')
    expect(getMembershipReport).not.toHaveBeenCalled()
  })

  it('shows event-session attendance distinctly from branch check-in counts', async () => {
    setDefaultResponses()
    const user = userEvent.setup()
    renderReports()
    await user.click(screen.getByRole('tab', { name: 'Events' }))

    expect(await screen.findByText('Autumn gathering')).toBeInTheDocument()
    expect(screen.getByText('Attendance by event session')).toBeInTheDocument()
    expect(screen.getByText(/separate from branch event check-in totals/)).toBeInTheDocument()
  })

  it('shows explicit empty states when the API returns no event attendance sessions', async () => {
    setDefaultResponses()
    vi.mocked(getEventsReport).mockResolvedValue({
      total_events: 0,
      upcoming_events_count: 0,
      past_events_count: 0,
      upcoming_events: [],
      past_events: [],
      event_attendance_summary: [],
    })
    const user = userEvent.setup()
    renderReports()
    await user.click(screen.getByRole('tab', { name: 'Events' }))

    expect(await screen.findByText('No event attendance sessions')).toBeInTheDocument()
  })

  it('uses the access-checked branch overview aggregates for branch performance', async () => {
    setDefaultResponses()
    renderReports('fellowship_coordinator')

    expect(await screen.findByText('Members across returned branches')).toBeInTheDocument()
    expect(screen.getByText('Central')).toBeInTheDocument()
    expect(getBranchOverview).toHaveBeenCalledOnce()
    expect(getBranches).not.toHaveBeenCalled()
  })

  it('requires an accessible branch before requesting a branch-scoped finance report', async () => {
    setDefaultResponses()
    const user = userEvent.setup()
    renderReports('finance_officer')
    await user.click(screen.getByRole('tab', { name: 'Finance' }))
    await screen.findByRole('option', { name: 'Central' })

    expect(getFinanceReport).not.toHaveBeenCalled()
    expect(getFinanceAccounts).not.toHaveBeenCalled()
    await user.selectOptions(screen.getByLabelText('Branch context'), 'branch-1')
    expect(await screen.findByText('Server-reported period balance')).toBeInTheDocument()
    expect(screen.getByText('Income and expenditure by month')).toBeInTheDocument()
    await waitFor(() => expect(getFinanceReport).toHaveBeenCalledWith(expect.objectContaining({
      branchId: 'branch-1',
      accountId: '',
    })))
    expect(screen.getAllByText('12500.15')).toHaveLength(2)
  })

  it('keeps the finance report visible when an optional category filter fails', async () => {
    setDefaultResponses()
    vi.mocked(getFinanceCategories).mockRejectedValue(new Error('Category filter unavailable'))
    const user = userEvent.setup()
    renderReports('finance_officer')
    await user.click(screen.getByRole('tab', { name: 'Finance' }))
    await screen.findByRole('option', { name: 'Central' })
    await user.selectOptions(screen.getByLabelText('Branch context'), 'branch-1')

    expect(await screen.findByText('Server-reported period balance')).toBeInTheDocument()
    expect(await screen.findByRole('alert')).toHaveTextContent('Category filter unavailable')
  })

  it('loads aggregate campaign analytics with branch context and does not request execution history', async () => {
    setDefaultResponses()
    const user = userEvent.setup()
    renderReports('department_leader')
    await user.click(screen.getByRole('tab', { name: 'Engagement' }))
    await screen.findByRole('option', { name: 'Central' })
    await user.selectOptions(screen.getByLabelText('Branch context'), 'branch-1')
    await user.selectOptions(await screen.findByLabelText('Campaign'), 'campaign-1')

    expect(await screen.findByText('71.43%')).toBeInTheDocument()
    expect(getFollowUpAnalytics).toHaveBeenCalledWith('campaign-1', 'branch-1')
    expect(getFollowUpCampaigns).toHaveBeenCalledWith(expect.objectContaining({
      page: 1,
      branchId: 'branch-1',
    }))
  })

  it('does not issue report requests for a role with no report access', async () => {
    setDefaultResponses()
    renderReports('member')

    expect(await screen.findByRole('alert')).toHaveTextContent('Your organization role is not permitted')
    expect(getMembershipReport).not.toHaveBeenCalled()
    expect(getEventsReport).not.toHaveBeenCalled()
    expect(getDateAttendanceReport).not.toHaveBeenCalled()
    expect(getFinanceReport).not.toHaveBeenCalled()
    expect(getFollowUpCampaigns).not.toHaveBeenCalled()
  })

  it('surfaces report API failures without substituting zeroes', async () => {
    setDefaultResponses()
    vi.mocked(getMembershipReport).mockRejectedValue(new Error('Membership report unavailable'))
    renderReports()

    expect(await screen.findByText('Membership report unavailable')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Retry report' })).toBeInTheDocument()
  })
})
