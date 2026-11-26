import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { getPublicEvent, registerForPublicEvent } from './events-api'
import { PublicEventPage } from './PublicEventPage'

vi.mock('./events-api', () => ({
  getPublicEvent: vi.fn(),
  registerForPublicEvent: vi.fn(),
}))

afterEach(() => vi.resetAllMocks())

function renderPublicEvent() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/events/event-1']}>
        <Routes>
          <Route path="/events/:eventId" element={<PublicEventPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('public event page', () => {
  it('shows organization-branded event details and registers a guest without workspace navigation', async () => {
    vi.mocked(getPublicEvent).mockResolvedValue({
      event_id: 'event-1',
      title: 'Annual Worship Night',
      description: 'An evening of worship and prayer.',
      event_date: '2026-12-12 17:00:00',
      location: 'Benin City',
      type: 'Worship',
      status: 'scheduled',
      image_url: 'https://cdn.example.org/event.jpg',
      organization_name: 'Grace Fellowship',
      organization_location: 'Benin City',
      organization_website: 'https://grace.example.org',
      organization_contact_email: 'office@grace.example.org',
      organization_contact_phone: '+2348000000000',
    })
    vi.mocked(registerForPublicEvent).mockResolvedValue(undefined)
    const user = userEvent.setup()
    renderPublicEvent()

    expect(await screen.findByRole('heading', { name: 'Annual Worship Night' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Grace Fellowship' })).toBeInTheDocument()
    expect(screen.getByAltText('Annual Worship Night event flyer')).toHaveAttribute('src', 'https://cdn.example.org/event.jpg')
    expect(screen.queryByText('Gatherly')).not.toBeInTheDocument()

    await user.type(screen.getByLabelText('Full name'), 'Ada Guest')
    await user.type(screen.getByLabelText('Email address'), 'ada@example.org')
    await user.type(screen.getByLabelText('Phone number'), '+2348012345678')
    await user.type(screen.getByLabelText('Date of birth'), '2000-01-01')
    await user.click(screen.getByRole('button', { name: 'Complete registration' }))

    expect(registerForPublicEvent).toHaveBeenCalledWith('event-1', {
      name: 'Ada Guest',
      email: 'ada@example.org',
      phone: '+2348012345678',
      date_of_birth: '2000-01-01',
    })
    expect(await screen.findByRole('status')).toHaveTextContent('Your registration has been received.')
  })

  it('shows an unavailable state when the public event API rejects the event', async () => {
    vi.mocked(getPublicEvent).mockRejectedValue(new Error('Event not found'))
    renderPublicEvent()

    expect(await screen.findByRole('heading', { name: 'Event unavailable' })).toBeInTheDocument()
    expect(screen.getByText('Event not found')).toBeInTheDocument()
  })
})
