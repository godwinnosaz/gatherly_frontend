import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useEffect } from 'react'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { TenantAuthProvider, useTenantAuth } from '../../shared/auth/AuthProviders'
import { createTenantTestUser } from '../../test/tenant-user'
import { platformTokenStore, tenantTokenStore } from '../../shared/auth/token-store'
import { getMembers } from '../members/members-api'
import { getEvent, getEvents, type EventRecord } from '../events/events-api'
import {
  createAttendanceSession,
  getAttendanceSession,
  getAttendanceSessions,
  markAttendance,
  type AttendanceSession,
  type AttendanceSessionDetails,
  type AttendanceSessionPage,
} from './attendance-api'
import { AttendancePage } from './AttendancePage'

vi.mock('./attendance-api', () => ({
  attendanceQueryKey: ['tenant-attendance'],
  createAttendanceSession: vi.fn(),
  getAttendanceSession: vi.fn(),
  getAttendanceSessions: vi.fn(),
  markAttendance: vi.fn(),
}))

vi.mock('../events/events-api', () => ({
  eventsQueryKey: ['tenant-events'],
  getEvent: vi.fn(),
  getEvents: vi.fn(),
}))

vi.mock('../members/members-api', () => ({
  getMembers: vi.fn(),
  membersQueryKey: ['tenant-members'],
}))

const session: AttendanceSession = {
  session_id: 'session-1',
  event_id: 'event-1',
  title: 'Sunday service',
  session_date: '2026-12-01',
  type: 'Service',
}

const event: EventRecord = {
  event_id: 'event-1',
  title: 'Sunday service',
  description: null,
  event_date: '2026-12-01 10:00:00',
  location: 'Main hall',
  type: 'Service',
  status: 'scheduled',
}

const details: AttendanceSessionDetails = {
  session,
  records: [{
    record_id: 'record-1',
    member_id: 'member-1',
    first_name: 'Ada',
    last_name: 'Lovelace',
    email: 'ada@example.com',
    status: 'present',
    created_at: '2026-12-01 10:05:00',
  }],
}

function sessionPage(overrides: Partial<AttendanceSessionPage> = {}): AttendanceSessionPage {
  return {
    sessions: [session],
    pagination: { page: 1, limit: 25, total: 1, pages: 1 },
    ...overrides,
  }
}

function renderAttendance(role = 'pastor', path = '/app/attendance') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  const router = createMemoryRouter(
    [
      { path: '/app/attendance', element: <AttendancePage /> },
      { path: '/app/attendance/:sessionId', element: <AttendancePage /> },
      { path: '/app/events/:eventId', element: <div>Event route</div> },
    ],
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
  useEffect(() => setUser(createTenantTestUser(role)), [role, setUser])
  return null
}

function setDefaultResponses() {
  vi.mocked(getAttendanceSessions).mockResolvedValue(sessionPage())
  vi.mocked(getAttendanceSession).mockResolvedValue(details)
  vi.mocked(getMembers).mockResolvedValue({
    members: [
      {
        member_id: 'member-1',
        first_name: 'Ada',
        last_name: 'Lovelace',
        email: 'ada@example.com',
        phone: null,
        status: 'active',
        user_id: null,
      },
      {
        member_id: 'member-2',
        first_name: 'Grace',
        last_name: 'Hopper',
        email: null,
        phone: null,
        status: 'active',
        user_id: null,
      },
    ],
    pagination: { page: 1, limit: 20, total: 2, pages: 1 },
  })
  vi.mocked(getEvents).mockResolvedValue({
    events: [event],
    pagination: { page: 1, limit: 50, total: 1, pages: 1 },
  })
  vi.mocked(getEvent).mockResolvedValue(event)
  vi.mocked(createAttendanceSession).mockResolvedValue({
    ...session,
    session_id: 'session-2',
  })
  vi.mocked(markAttendance).mockResolvedValue(undefined)
}

afterEach(() => {
  vi.clearAllMocks()
  tenantTokenStore.clear()
  platformTokenStore.clear()
})

describe('attendance management', () => {
  it('lists sessions and opens an attendance overview with real status summaries', async () => {
    setDefaultResponses()
    const user = userEvent.setup()
    renderAttendance('pastor', '/app/attendance/session-1')

    expect(await screen.findByRole('heading', { name: 'Sunday service' })).toBeInTheDocument()
    const summary = screen.getByLabelText('Attendance summary')
    expect(summary).toHaveTextContent('Present1')
    expect(summary).toHaveTextContent('Marked1')
    expect(screen.getByText('Ada Lovelace')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'View linked event' })).toHaveAttribute(
      'href',
      '/app/events/event-1',
    )
    expect(getAttendanceSession).toHaveBeenCalledWith('session-1')
    await user.click(screen.getByRole('button', { name: 'All sessions' }))
    expect(await screen.findByRole('heading', { name: 'Attendance sessions' })).toBeInTheDocument()
    expect(getAttendanceSessions).toHaveBeenCalledWith(1, 25)
  })

  it('updates existing records and records new member statuses without duplicate submits', async () => {
    setDefaultResponses()
    let finishMark: (() => void) | undefined
    vi.mocked(markAttendance).mockImplementation(() => new Promise<void>((resolve) => {
      finishMark = resolve
    }))
    const user = userEvent.setup()
    renderAttendance('pastor', '/app/attendance/session-1')

    await screen.findByRole('heading', { name: 'Sunday service' })
    await user.selectOptions(screen.getByLabelText('Attendance status for Ada Lovelace'), 'absent')
    await user.selectOptions(screen.getByLabelText('Attendance status for Grace Hopper'), 'excused')
    await user.click(screen.getByRole('button', { name: 'Save attendance' }))
    expect(await screen.findByRole('button', { name: 'Saving…' })).toBeDisabled()
    expect(markAttendance).toHaveBeenCalledTimes(1)
    expect(markAttendance).toHaveBeenCalledWith('session-1', [
      { member_id: 'member-1', status: 'absent' },
      { member_id: 'member-2', status: 'excused' },
    ])
    await user.click(screen.getByRole('button', { name: 'Saving…' }))
    expect(markAttendance).toHaveBeenCalledTimes(1)

    finishMark?.()
    expect(await screen.findByRole('status')).toHaveTextContent('Attendance was saved.')
  })

  it('creates an event-linked session using the selected API event', async () => {
    setDefaultResponses()
    const user = userEvent.setup()
    renderAttendance()

    await user.click(await screen.findByRole('button', { name: 'Create session' }))
    const form = within(screen.getByRole('dialog'))
    await screen.findByRole('option', { name: /Sunday service/ })
    await user.type(form.getByLabelText('Session title'), 'Evening service')
    fireEvent.change(form.getByLabelText('Session date'), {
      target: { value: '2026-12-02' },
    })
    await user.selectOptions(form.getByLabelText('Link to event'), 'event-1')
    await user.click(form.getByRole('button', { name: /^Create session$/ }))

    await waitFor(() => {
      expect(vi.mocked(createAttendanceSession).mock.calls[0]?.[0]).toEqual({
        title: 'Evening service',
        session_date: '2026-12-02',
        type: 'Service',
        event_id: 'event-1',
      })
    })
    expect(await screen.findByRole('heading', { name: 'Record attendance' })).toBeInTheDocument()
  })

  it('allows an unlinked session when optional event choices are unavailable', async () => {
    setDefaultResponses()
    vi.mocked(getEvents).mockRejectedValue(new Error('Event service unavailable'))
    const user = userEvent.setup()
    renderAttendance()

    await user.click(await screen.findByRole('button', { name: 'Create session' }))
    const form = within(screen.getByRole('dialog'))
    expect(await form.findByRole('alert')).toHaveTextContent(
      'You can still create a session without linking an event.',
    )
    await user.type(form.getByLabelText('Session title'), 'Unlinked service')
    fireEvent.change(form.getByLabelText('Session date'), {
      target: { value: '2026-12-03' },
    })
    await user.click(form.getByRole('button', { name: /^Create session$/ }))

    await waitFor(() => {
      expect(vi.mocked(createAttendanceSession).mock.calls[0]?.[0]).toEqual({
        title: 'Unlinked service',
        session_date: '2026-12-03',
        type: 'Service',
      })
    })
  })

  it('shows endpoint failures and hides attendance data from unauthorized roles', async () => {
    setDefaultResponses()
    vi.mocked(getAttendanceSessions).mockRejectedValue(new Error('Attendance service unavailable'))
    renderAttendance('member')

    expect(await screen.findByRole('heading', { name: 'Attendance access restricted' })).toBeInTheDocument()
    expect(screen.queryByText('Sunday service')).not.toBeInTheDocument()
    expect(getAttendanceSessions).not.toHaveBeenCalled()
  })

  it('shows a real API failure for authorized users instead of an empty session state', async () => {
    setDefaultResponses()
    vi.mocked(getAttendanceSessions).mockRejectedValue(new Error('Attendance service unavailable'))
    renderAttendance('pastor')

    expect(await screen.findByRole('alert')).toHaveTextContent('Attendance service unavailable')
    expect(screen.queryByText('No attendance sessions')).not.toBeInTheDocument()
  })
})
