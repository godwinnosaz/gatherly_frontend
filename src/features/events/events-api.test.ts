import type { AxiosResponse } from 'axios'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { apiClient, scopedRequestHeaders } from '../../shared/api/api-client'
import {
  checkInEventMember,
  createEvent,
  getEvent,
  getEventAttendees,
  getEvents,
  updateEvent,
} from './events-api'

const event = {
  event_id: 17,
  title: 'Sunday service',
  description: 'Weekly gathering',
  event_date: '2026-12-01 10:00:00',
  location: 'Main hall',
  type: 'Service',
  status: 'scheduled',
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('events API contract', () => {
  it('loads events with server pagination and normalizes numeric IDs', async () => {
    const request = vi.spyOn(apiClient, 'get').mockResolvedValue({
      data: {
        status: true,
        data: [event],
        pagination: { page: 2, limit: 25, total: 26, pages: 2 },
      },
    } as AxiosResponse)

    await expect(getEvents(2, 25)).resolves.toEqual({
      events: [{ ...event, event_id: '17' }],
      pagination: { page: 2, limit: 25, total: 26, pages: 2 },
    })
    expect(request).toHaveBeenCalledWith('/events', {
      headers: scopedRequestHeaders('tenant'),
      params: { page: 2, limit: 25 },
    })
  })

  it('uses the tenant-scoped detail, create, and update endpoints', async () => {
    const get = vi.spyOn(apiClient, 'get').mockResolvedValueOnce({
      data: { status: true, data: event },
    } as AxiosResponse)
    const post = vi.spyOn(apiClient, 'post')
      .mockResolvedValueOnce({ data: { status: true, message: 'Event scheduled' } } as AxiosResponse)
      .mockResolvedValueOnce({ data: { status: true, data: { ...event, status: 'cancelled' } } } as AxiosResponse)

    await expect(getEvent('event/17')).resolves.toMatchObject({ event_id: '17' })
    await createEvent({
      title: ' New gathering ',
      event_date: '2026-12-01T10:00',
      type: ' Service ',
      location: ' Hall ',
      description: ' Notes ',
    })
    await expect(updateEvent('event/17', {
      title: 'New gathering',
      event_date: '2026-12-01T10:00',
      type: 'Service',
      location: 'Hall',
      description: 'Notes',
      status: 'cancelled',
    })).resolves.toMatchObject({ status: 'cancelled' })

    expect(get).toHaveBeenCalledWith('/events/show/event%2F17', {
      headers: scopedRequestHeaders('tenant'),
    })
    const createBody = post.mock.calls[0]![1] as FormData
    expect(createBody).toBeInstanceOf(FormData)
    expect(createBody.get('title')).toBe('New gathering')
    expect(post).toHaveBeenNthCalledWith(1, '/events', createBody, { headers: scopedRequestHeaders('tenant') })
    const updateBody = post.mock.calls[1]![1] as FormData
    expect(updateBody).toBeInstanceOf(FormData)
    expect(updateBody.get('status')).toBe('cancelled')
    expect(post).toHaveBeenNthCalledWith(2, '/events/update/event%2F17', updateBody, { headers: scopedRequestHeaders('tenant') })
  })

  it('loads actual check-ins and submits the event/member identifiers', async () => {
    const get = vi.spyOn(apiClient, 'get').mockResolvedValue({
      data: {
        status: true,
        data: {
          attendees: [{
            attendance_id: 9,
            event_id: 17,
            member_id: 3,
            first_name: 'Ada',
            last_name: 'Lovelace',
            email: null,
            created_at: '2026-12-01 10:05:00',
          }],
        },
      },
    } as AxiosResponse)
    const post = vi.spyOn(apiClient, 'post').mockResolvedValue({
      data: { status: true, message: 'Member checked in' },
    } as AxiosResponse)

    await expect(getEventAttendees('17')).resolves.toMatchObject([{
      attendance_id: '9',
      event_id: '17',
      member_id: '3',
      status: 'checked_in',
    }])
    await checkInEventMember('17', '3')
    expect(get).toHaveBeenCalledWith('/events/attendance/17', {
      headers: scopedRequestHeaders('tenant'),
    })
    expect(post).toHaveBeenCalledWith('/events/checkIn', {
      event_id: '17',
      member_id: '3',
    }, { headers: scopedRequestHeaders('tenant') })
  })

  it('rejects invalid pagination and propagates duplicate check-in errors', async () => {
    vi.spyOn(apiClient, 'get').mockResolvedValue({
      data: { status: true, data: [], pagination: { page: 1, limit: 25, total: 0, pages: 0 } },
    } as AxiosResponse)
    await expect(getEvents(1, 25)).rejects.toThrow('The API returned invalid event pagination metadata.')

    vi.spyOn(apiClient, 'post').mockRejectedValue(new Error('Member already checked in.'))
    await expect(checkInEventMember('17', '3')).rejects.toThrow('Member already checked in.')
  })
})
