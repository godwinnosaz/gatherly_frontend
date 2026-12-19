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
  communicationChannelsQueryKey,
  communicationUsageQueryKey,
  getCommunicationChannels,
  getCommunicationUsage,
  getSmsHistory,
  sendEmail,
  type CommunicationChannels,
  type CommunicationUsage,
  type EmailDispatchResult,
} from './communications-api'
import { CommunicationsPage } from './CommunicationsPage'

vi.mock('./communications-api', () => ({
  communicationChannelsQueryKey: ['tenant-communications', 'channels'],
  communicationUsageQueryKey: ['tenant-communications', 'usage'],
  getCommunicationChannels: vi.fn(),
  getCommunicationUsage: vi.fn(),
  getSmsHistory: vi.fn(),
  sendEmail: vi.fn(),
  smsHistoryQueryKey: ['tenant-communications', 'sms-history'],
}))

vi.mock('../members/members-api', () => ({
  getMemberBranches: vi.fn(),
  getMembers: vi.fn(),
  membersQueryKey: ['tenant-members'],
}))

const channels: CommunicationChannels = {
  sms: {
    configured: true,
    provider: 'Test SMS provider',
    enabled: true,
    sender_identity: 'Gatherly',
  },
  whatsapp: {
    configured: false,
    provider: null,
    enabled: false,
    onboarding_status: null,
  },
}

const usage: CommunicationUsage = {
  tenant_id: 'tenant-1',
  period: '2026-11',
  billing_policy: {
    model: 'postpaid',
    wallet_enabled: false,
    prepaid_credits: false,
    automatic_charges_authorized: false,
    statement_status: 'not_generated',
  },
  summary: {
    total_recipients: 4,
    total_estimated_cost_ngn: 125.5,
    total_actual_cost_ngn: 100,
    currency: 'NGN',
  },
  channels: [],
  recent_records: [{
    usage_id: 'usage-1',
    channel: 'email',
    message_category: null,
    template_name: null,
    recipient_count: 4,
    dispatch_status: 'completed',
    delivery_status: 'delivered',
    estimated_cost: '0',
    actual_cost: null,
    created_at: '2026-11-16 10:00:00',
  }],
}

const result: EmailDispatchResult = {
  total: 1,
  sent: 1,
  failed: 0,
  results: [{
    member_id: 'member-1',
    member_name: 'Ada Member',
    email: 'ada@example.test',
    status: 'sent',
    error_message: null,
  }],
}

function renderCommunications(role = 'super_admin') {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const router = createMemoryRouter(
    [{ path: '/app/communications', element: <CommunicationsPage /> }],
    { initialEntries: ['/app/communications'] },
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
  vi.mocked(getCommunicationChannels).mockResolvedValue(channels)
  vi.mocked(getCommunicationUsage).mockResolvedValue(usage)
  vi.mocked(getSmsHistory).mockResolvedValue([])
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
  vi.mocked(sendEmail).mockResolvedValue(result)
}

afterEach(() => {
  vi.clearAllMocks()
  tenantTokenStore.clear()
  platformTokenStore.clear()
})

describe('communications management', () => {
  it('shows server usage and SMS readiness without offering unsafe SMS dispatch', async () => {
    setDefaultResponses()
    renderCommunications()

    expect(await screen.findByText('NGN 125.5')).toBeInTheDocument()
    expect(screen.getByText('Test SMS provider · Gatherly')).toBeInTheDocument()
    expect(screen.getByText('SMS dispatch unavailable')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Send SMS/i })).not.toBeInTheDocument()
    expect(getSmsHistory).toHaveBeenCalledWith('', 50)
    expect(sendEmail).not.toHaveBeenCalled()
    expect(communicationChannelsQueryKey).toEqual(['tenant-communications', 'channels'])
    expect(communicationUsageQueryKey).toEqual(['tenant-communications', 'usage'])
  })

  it('confirms email dispatch, prevents duplicate submission, and shows the backend result', async () => {
    setDefaultResponses()
    let finishDispatch: ((value: EmailDispatchResult) => void) | undefined
    vi.mocked(sendEmail).mockImplementation(() => new Promise((resolve) => {
      finishDispatch = resolve
    }))
    const user = userEvent.setup()
    renderCommunications()

    await screen.findByRole('checkbox', { name: /ada@example.test/i })
    fireEvent.change(screen.getByLabelText('Subject'), { target: { value: 'Sunday update' } })
    fireEvent.change(screen.getByLabelText('Message'), { target: { value: 'Join us this weekend.' } })
    await user.click(screen.getByRole('checkbox', { name: /ada@example.test/i }))
    await user.click(screen.getByRole('button', { name: 'Review email' }))

    const dialog = within(screen.getByRole('dialog'))
    expect(screen.getByRole('dialog').textContent).toContain('1 selected active member(s)?')
    await user.click(dialog.getByRole('button', { name: 'Confirm and send' }))
    expect(await dialog.findByRole('button', { name: 'Sending…' })).toBeDisabled()
    expect(sendEmail).toHaveBeenCalledTimes(1)
    expect(vi.mocked(sendEmail).mock.calls[0]?.[0]).toEqual({
      subject: 'Sunday update',
      message: 'Join us this weekend.',
      member_ids: ['member-1'],
    })
    expect(vi.mocked(sendEmail).mock.calls[0]?.[1]).toBe('')

    finishDispatch?.(result)
    expect(await screen.findByText('Backend reported 1 sent and 0 failed out of 1 recipients.')).toBeInTheDocument()
  })

  it('opens a manual WhatsApp handoff with a prefilled draft and never dispatches through the API', async () => {
    setDefaultResponses()
    const user = userEvent.setup()
    renderCommunications()

    await screen.findByText('WhatsApp handoff')
    await user.type(screen.getByLabelText('Message draft'), 'Service starts at 9 AM')
    await user.click(screen.getByRole('checkbox', { name: 'Select Ada Member for WhatsApp handoff' }))

    const link = await screen.findByRole('link', { name: 'Open WhatsApp chat' })
    expect(link).toHaveAttribute(
      'href',
      'https://wa.me/2348000000000?text=Service%20starts%20at%209%20AM',
    )
    expect(link).toHaveAttribute('target', '_blank')
    expect(link).toHaveAttribute('rel', 'noopener noreferrer')
    expect(sendEmail).not.toHaveBeenCalled()
  })

  it('keeps composition hidden for roles without email or SMS send permissions', async () => {
    setDefaultResponses()
    const user = userEvent.setup()
    renderCommunications('member')

    await screen.findByRole('option', { name: 'Central' })
    await user.selectOptions(screen.getByLabelText('Branch context'), 'branch-1')
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Your organization role is not permitted to send email or SMS.',
    )
    expect(screen.queryByRole('button', { name: 'Review email' })).not.toBeInTheDocument()
    expect(getMembers).not.toHaveBeenCalled()
    expect(sendEmail).not.toHaveBeenCalled()
  })

  it('shows communication usage and channel API errors rather than replacing them with empty data', async () => {
    setDefaultResponses()
    vi.mocked(getCommunicationUsage).mockRejectedValue(new Error('Usage unavailable'))
    vi.mocked(getCommunicationChannels).mockRejectedValue(new Error('Channel status unavailable'))
    const user = userEvent.setup()
    renderCommunications()

    expect(await screen.findByText('Usage unavailable')).toBeInTheDocument()
    expect(await screen.findByText('Channel status unavailable')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Retry usage' }))
    await waitFor(() => expect(getCommunicationUsage).toHaveBeenCalledTimes(2))
  })
})
