import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useEffect } from 'react'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { TenantAuthProvider, useTenantAuth } from '../../shared/auth/AuthProviders'
import { createTenantTestUser } from '../../test/tenant-user'
import { getMembers } from '../members/members-api'
import {
  checkInEventGuest,
  checkInEventMember,
  createEvent,
  getEvent,
  getEventAttendees,
  getEventGuestRegistrations,
  getEvents,
  updateEvent,
  type EventPage,
  type EventRecord,
} from './events-api'
import { EventsPage } from './EventsPage'

vi.mock('./events-api', () => ({
  checkInEventGuest: vi.fn(),
  checkInEventMember: vi.fn(),
  createEvent: vi.fn(),
  eventsQueryKey: ['tenant-events'],
  getEvent: vi.fn(),
  getEventAttendees: vi.fn(),
  getEventGuestRegistrations: vi.fn(),
  getEvents: vi.fn(),
  updateEvent: vi.fn(),
}))

vi.mock('../members/members-api', () => ({
  getMembers: vi.fn(),
  membersQueryKey: ['tenant-members'],
}))

const event: EventRecord = {
  event_id: 'event-1',
  title: 'Sunday service',
  description: 'Weekly gathering',
  event_date: '2026-12-01 10:00:00',
  location: 'Main hall',
  type: 'Service',
  status: 'scheduled',
}

function eventPage(overrides: Partial<EventPage> = {}): EventPage {
  return {
    events: [event],
    pagination: { page: 1, limit: 25, total: 1, pages: 1 },
    ...overrides,
  }
}

function renderEvents(role = 'super_admin', path = '/app/events') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  const router = createMemoryRouter(
    [
      { path: '/app/events', element: <EventsPage /> },
      { path: '/app/events/:eventId', element: <EventsPage /> },
      { path: '/app/attendance', element: <div>Attendance route</div> },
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
  vi.mocked(getEvents).mockResolvedValue(eventPage())
  vi.mocked(getEvent).mockResolvedValue(event)
  vi.mocked(getEventAttendees).mockResolvedValue([])
  vi.mocked(getEventGuestRegistrations).mockResolvedValue([])
  vi.mocked(getMembers).mockResolvedValue({
    members: [{
      member_id: 'member-1',
      first_name: 'Ada',
      last_name: 'Lovelace',
      email: 'ada@example.com',
      phone: null,
      status: 'active',
      user_id: null,
    }],
    pagination: { page: 1, limit: 10, total: 1, pages: 1 },
  })
  vi.mocked(createEvent).mockResolvedValue(undefined)
  vi.mocked(updateEvent).mockResolvedValue({ ...event, status: 'cancelled' })
  vi.mocked(checkInEventGuest).mockResolvedValue(undefined)
  vi.mocked(checkInEventMember).mockResolvedValue(undefined)
}

afterEach(() => {
  vi.clearAllMocks()
})

describe('events management', () => {
  it('renders server data and requests the next page when pagination changes', async () => {
    setDefaultResponses()
    vi.mocked(getEvents).mockImplementation(async (page, limit) => ({
      events: page === 1 ? [event] : [{ ...event, event_id: 'event-2', title: 'Community meal' }],
      pagination: { page, limit, total: 26, pages: 2 },
    }))
    const user = userEvent.setup()
    renderEvents()

    expect(await screen.findByRole('heading', { name: 'Sunday service' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Next' }))
    expect(await screen.findByRole('heading', { name: 'Community meal' })).toBeInTheDocument()
    await waitFor(() => expect(getEvents).toHaveBeenLastCalledWith(2, 25))
  })

  it('validates event creation before sending a request', async () => {
    setDefaultResponses()
    const user = userEvent.setup()
    renderEvents()

    await user.click(await screen.findByRole('button', { name: 'Create event' }))
    const form = within(screen.getByRole('dialog'))
    await user.click(form.getByRole('button', { name: /^Create event$/ }))
    expect(await screen.findByText('Enter an event title.')).toBeInTheDocument()
    expect(createEvent).not.toHaveBeenCalled()
  })

  it('prevents duplicate submissions while event creation is pending', async () => {
    setDefaultResponses()
    let finishCreate: (() => void) | undefined
    vi.mocked(createEvent).mockImplementation(() => new Promise<void>((resolve) => {
      finishCreate = resolve
    }))
    const user = userEvent.setup()
    renderEvents()

    await user.click(await screen.findByRole('button', { name: 'Create event' }))
    const form = within(screen.getByRole('dialog'))
    await user.type(form.getByLabelText(/Event title/), 'Community meal')
    fireEvent.change(form.getByLabelText('Date and time'), {
      target: { value: '2026-12-02T18:00' },
    })
    await user.click(form.getByRole('button', { name: /^Create event$/ }))
    expect(await form.findByRole('button', { name: 'Saving…' })).toBeDisabled()
    await user.click(form.getByRole('button', { name: 'Saving…' }))
    expect(createEvent).toHaveBeenCalledTimes(1)
    expect(vi.mocked(createEvent).mock.calls[0]?.[0]).toMatchObject({
      title: 'Community meal',
      event_date: '2026-12-02T18:00',
    })

    finishCreate?.()
    expect(await screen.findByRole('status')).toHaveTextContent('The event was created.')
  })

  it('requires confirmation before changing an event to cancelled', async () => {
    setDefaultResponses()
    const user = userEvent.setup()
    renderEvents('super_admin', '/app/events/event-1')

    expect((await screen.findAllByRole('heading', { name: 'Sunday service' })).length).toBeGreaterThan(0)
    await user.click(screen.getByRole('button', { name: 'Edit event' }))
    await user.selectOptions(screen.getByLabelText('Status'), 'cancelled')
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(await screen.findByRole('heading', { name: 'Cancel event?' })).toBeInTheDocument()
    expect(updateEvent).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Confirm cancellation' }))
    await waitFor(() => {
      expect(updateEvent).toHaveBeenCalledWith('event-1', expect.objectContaining({
        status: 'cancelled',
        title: 'Sunday service',
      }))
    })
    expect(await screen.findByRole('status')).toHaveTextContent('The event was updated.')
  })

  it('reports public guest registrations and checks in guests within the event window', async () => {
    setDefaultResponses()
    const startsAt = new Date(Date.now() - 60 * 60 * 1000)
    const pad = (value: number) => String(value).padStart(2, '0')
    const localStart = `${startsAt.getFullYear()}-${pad(startsAt.getMonth() + 1)}-${pad(startsAt.getDate())} ${pad(startsAt.getHours())}:${pad(startsAt.getMinutes())}:00`
    vi.mocked(getEvent).mockResolvedValue({ ...event, event_date: localStart })
    vi.mocked(getEventGuestRegistrations).mockResolvedValue([{
      registration_id: 'registration-1',
      guest_name: 'Grace Hopper',
      email: 'grace@example.com',
      phone: '+2348012345678',
      status: 'registered',
      created_at: localStart,
      updated_at: localStart,
    }])
    const user = userEvent.setup()
    renderEvents('super_admin', '/app/events/event-1')

    expect(await screen.findByRole('heading', { name: 'Public guest registrations' })).toBeInTheDocument()
    expect(await screen.findByText('Grace Hopper')).toBeInTheDocument()
    expect(screen.getByText(/registered guests/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Check in guest' }))

    await waitFor(() => expect(checkInEventGuest).toHaveBeenCalledWith('event-1', 'registration-1'))
    expect(await screen.findByRole('status')).toHaveTextContent('The guest was checked in.')
    expect(getEventGuestRegistrations).toHaveBeenCalledWith('event-1')
  })

  it('shows API failures and hides management actions from unauthorized roles', async () => {
    setDefaultResponses()
    vi.mocked(getEvents).mockRejectedValue(new Error('Events are unavailable'))
    renderEvents('member')

    expect(await screen.findByRole('alert')).toHaveTextContent('Events are unavailable')
    expect(screen.queryByRole('button', { name: 'Create event' })).not.toBeInTheDocument()
  })
})
