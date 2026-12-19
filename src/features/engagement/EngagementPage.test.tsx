import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useEffect } from 'react'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { TenantAuthProvider, useTenantAuth } from '../../shared/auth/AuthProviders'
import { createTenantTestUser } from '../../test/tenant-user'
import { platformTokenStore, tenantTokenStore } from '../../shared/auth/token-store'
import { getMemberBranches, getMembers } from '../members/members-api'
import {
  createFollowUpCampaign,
  getAnnouncements,
  getFollowUpCampaign,
  getFollowUpCampaigns,
  getNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  transitionFollowUpCampaign,
  updateFollowUpCampaign,
  type Announcement,
  type FollowUpCampaign,
  type FollowUpCampaignDetails,
  type NotificationRecord,
} from './engagement-api'
import { EngagementPage } from './EngagementPage'

vi.mock('./engagement-api', () => ({
  announcementsQueryKey: ['tenant-engagement', 'announcements'],
  createFollowUpCampaign: vi.fn(),
  engagementQueryKey: ['tenant-engagement'],
  followUpsQueryKey: ['tenant-engagement', 'follow-ups'],
  getAnnouncements: vi.fn(),
  getFollowUpCampaign: vi.fn(),
  getFollowUpCampaigns: vi.fn(),
  getNotifications: vi.fn(),
  markAllNotificationsRead: vi.fn(),
  markNotificationRead: vi.fn(),
  notificationsQueryKey: ['tenant-engagement', 'notifications'],
  transitionFollowUpCampaign: vi.fn(),
  updateFollowUpCampaign: vi.fn(),
}))

vi.mock('../members/members-api', () => ({
  getMemberBranches: vi.fn(),
  getMembers: vi.fn(),
  membersQueryKey: ['tenant-members'],
}))

const announcement: Announcement = {
  announcement_id: 'announcement-1',
  title: 'Sunday gathering',
  content: 'Join us at 10:00.',
  target_audience: 'all',
  status: 'published',
  created_at: '2026-11-16 10:00:00',
  updated_at: '2026-11-16 10:00:00',
}

const unreadNotification: NotificationRecord = {
  notification_id: 'notification-1',
  title: 'Budget approval',
  message: 'A budget request needs review.',
  type: 'approval',
  is_read: false,
  created_at: '2026-11-16 11:00:00',
  updated_at: '2026-11-16 11:00:00',
}

const campaign: FollowUpCampaign = {
  campaign_id: 'campaign-1',
  branch_id: null,
  name: 'New member welcome',
  description: 'Welcome new members.',
  audience_type: 'selected',
  status: 'active',
  channel: 'email',
  trigger_type: 'new_member',
  trigger_config: {},
  schedule_type: 'immediate',
  scheduled_at: null,
  timezone: 'UTC',
  created_at: '2026-11-16 10:00:00',
  steps_count: 1,
  executions_count: 1,
  last_activity_at: '2026-11-16 11:00:00',
  delivered_count: 1,
  failed_count: 0,
  delivery_rate: 100,
}

const campaignDetails: FollowUpCampaignDetails = {
  campaign,
  audience: { audience_type: 'selected' },
  steps: [{
    step_id: 'step-1',
    step_order: 1,
    delay_amount: 0,
    delay_unit: 'minutes',
    message_template: 'Welcome, {first_name}.',
    is_active: true,
  }],
  executions: [{
    execution_id: 'execution-1',
    status: 'delivered',
    member_name: 'Ada Member',
    message_template: 'Welcome, {first_name}.',
    created_at: '2026-11-16 11:00:00',
    scheduled_at: null,
    delivered_at: '2026-11-16 11:01:00',
    failure_reason: null,
  }],
  analytics: {
    total_executions: 1,
    scheduled: 0,
    processing: 0,
    sent: 0,
    delivered: 1,
    failed: 0,
    cancelled: 0,
    skipped: 0,
    retry_count: 0,
    delivery_rate: 100,
    failure_rate: 0,
  },
}

function renderEngagement(role = 'super_admin', path = '/app/engagement') {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const router = createMemoryRouter(
    [{ path: '/app/engagement', element: <EngagementPage /> }],
    { initialEntries: [path] },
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
  vi.mocked(getAnnouncements).mockResolvedValue([announcement])
  vi.mocked(getNotifications).mockResolvedValue([unreadNotification])
  vi.mocked(getMemberBranches).mockResolvedValue([{ branch_id: 'branch-1', name: 'Central', status: 'active' }])
  vi.mocked(getMembers).mockResolvedValue({
    members: [{
      member_id: 'member-1',
      first_name: 'Ada',
      last_name: 'Member',
      email: 'ada@example.test',
      phone: '+2348000000000',
      status: 'active',
      user_id: null,
    }],
    pagination: { page: 1, limit: 50, total: 1, pages: 1 },
  })
  vi.mocked(getFollowUpCampaigns).mockResolvedValue({
    campaigns: [campaign],
    pagination: { page: 1, limit: 25, total: 1, pages: 1 },
  })
  vi.mocked(getFollowUpCampaign).mockResolvedValue(campaignDetails)
  vi.mocked(createFollowUpCampaign).mockResolvedValue({ campaign_id: 'campaign-new', status: 'draft', channel: 'email' })
  vi.mocked(updateFollowUpCampaign).mockResolvedValue()
  vi.mocked(transitionFollowUpCampaign).mockResolvedValue()
  vi.mocked(markNotificationRead).mockResolvedValue()
  vi.mocked(markAllNotificationsRead).mockResolvedValue()
}

afterEach(() => {
  vi.clearAllMocks()
  tenantTokenStore.clear()
  platformTokenStore.clear()
})

describe('engagement management', () => {
  it('renders the authenticated notification inbox and marks a notification read', async () => {
    setDefaultResponses()
    const user = userEvent.setup()
    renderEngagement()

    expect(await screen.findByText('1 unread of 1 returned notifications.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Mark as read' }))
    await waitFor(() => expect(vi.mocked(markNotificationRead).mock.calls[0]?.[0]).toBe('notification-1'))
    expect(getNotifications).toHaveBeenCalled()
    expect(markAllNotificationsRead).not.toHaveBeenCalled()
  })

  it('lists published announcements read-only with local search and no unsupported authoring action', async () => {
    setDefaultResponses()
    const user = userEvent.setup()
    renderEngagement('member', '/app/engagement?tab=announcements')

    expect(await screen.findByRole('heading', { name: 'Sunday gathering' })).toBeInTheDocument()
    expect(screen.getByText('Published')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Create announcement/i })).not.toBeInTheDocument()
    await user.type(screen.getByLabelText('Search loaded announcements'), 'not found')
    expect(await screen.findByText('No matching announcements')).toBeInTheDocument()
    expect(vi.mocked(getAnnouncements).mock.calls.length).toBe(1)
  })

  it('shows server campaign metrics and pauses active campaigns without exposing an activation action', async () => {
    setDefaultResponses()
    const user = userEvent.setup()
    renderEngagement('super_admin', '/app/engagement?tab=follow-ups')

    expect(await screen.findByRole('heading', { name: 'New member welcome' })).toBeInTheDocument()
    expect(screen.getByText('100%')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'View details' }))
    expect(await screen.findByText('Ada Member')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Pause' }))
    await waitFor(() => expect(transitionFollowUpCampaign).toHaveBeenCalledWith(
      'campaign-1',
      'pause',
      '',
    ))
    expect(getFollowUpCampaign).toHaveBeenCalledWith('campaign-1', '')
    expect(screen.queryByRole('button', { name: 'Activate' })).not.toBeInTheDocument()
  })

  it('creates a draft campaign with actual member IDs and does not activate or dispatch it', async () => {
    setDefaultResponses()
    const user = userEvent.setup()
    renderEngagement('super_admin', '/app/engagement?tab=follow-ups')

    await user.click(await screen.findByRole('button', { name: 'Create draft campaign' }))
    const dialog = within(screen.getByRole('dialog'))
    expect(await dialog.findByText('Ada Member')).toBeInTheDocument()
    fireEvent.change(dialog.getByLabelText('Campaign name'), { target: { value: 'Welcome series' } })
    await user.click(dialog.getByRole('checkbox'))
    fireEvent.change(dialog.getByLabelText(/Message template/), {
      target: { value: 'Welcome, {first_name}.' },
    })
    await user.click(dialog.getByRole('button', { name: 'Save draft' }))

    await waitFor(() => expect(createFollowUpCampaign).toHaveBeenCalledTimes(1))
    expect(vi.mocked(createFollowUpCampaign).mock.calls[0]?.[0]).toMatchObject({
      name: 'Welcome series',
      status: 'draft',
      trigger_type: 'manual',
      audience: { selected_member_ids: ['member-1'] },
      steps: [{ message_template: 'Welcome, {first_name}.' }],
    })
    expect(transitionFollowUpCampaign).not.toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: 'Execute campaign' })).not.toBeInTheDocument()
  })

  it('requires explicit acknowledgement before activating or resuming an SMS campaign', async () => {
    setDefaultResponses()
    const pausedCampaign = { ...campaign, status: 'paused' as const, channel: 'sms' as const }
    vi.mocked(getFollowUpCampaigns).mockResolvedValue({
      campaigns: [pausedCampaign],
      pagination: { page: 1, limit: 25, total: 1, pages: 1 },
    })
    const user = userEvent.setup()
    renderEngagement('super_admin', '/app/engagement?tab=follow-ups')

    await user.click(await screen.findByRole('button', { name: 'Resume' }))
    const dialog = within(screen.getByRole('dialog', { name: 'Activate follow-up campaign?' }))
    expect(dialog.getByText(/Only members with explicit SMS opt-in are eligible/)).toBeInTheDocument()
    const confirm = dialog.getByRole('button', { name: 'Confirm activation' })
    expect(confirm).toBeDisabled()

    await user.click(dialog.getByRole('checkbox'))
    expect(confirm).toBeEnabled()
    await user.click(confirm)

    await waitFor(() => expect(transitionFollowUpCampaign).toHaveBeenCalledWith('campaign-1', 'activate', ''))
    expect(await screen.findByRole('heading', { name: 'New member welcome' })).toBeInTheDocument()
  })

  it('does not request follow-up records for roles without view permission', async () => {
    setDefaultResponses()
    renderEngagement('member', '/app/engagement?tab=follow-ups')

    expect(await screen.findByText('Your organization role is not permitted to view follow-up campaign records.')).toBeInTheDocument()
    expect(getFollowUpCampaigns).not.toHaveBeenCalled()
    expect(getFollowUpCampaign).not.toHaveBeenCalled()
    expect(createFollowUpCampaign).not.toHaveBeenCalled()
  })

  it('renders empty and API failure states without success-shaped fallbacks', async () => {
    setDefaultResponses()
    vi.mocked(getNotifications).mockResolvedValue([])
    vi.mocked(getAnnouncements).mockRejectedValue(new Error('Announcement service unavailable'))
    renderEngagement('member', '/app/engagement?tab=announcements')

    expect(await screen.findByText('Announcement service unavailable')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Retry announcements' })).toBeInTheDocument()
  })
})
