import type { AxiosResponse } from 'axios'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { apiClient, scopedRequestHeaders } from '../../shared/api/api-client'
import {
  createAttendanceSession,
  getAttendanceSession,
  getAttendanceSessions,
  markAttendance,
} from './attendance-api'

afterEach(() => {
  vi.restoreAllMocks()
})

describe('attendance API contract', () => {
  it('loads paginated sessions and normalizes numeric IDs', async () => {
    const request = vi.spyOn(apiClient, 'get').mockResolvedValue({
      data: {
        status: true,
        data: [{
          session_id: 12,
          event_id: 4,
          title: 'Sunday service',
          session_date: '2026-12-01',
          type: 'Service',
        }],
        pagination: { page: 1, limit: 25, total: 1, pages: 1 },
      },
    } as AxiosResponse)

    await expect(getAttendanceSessions(1, 25)).resolves.toMatchObject({
      sessions: [{ session_id: '12', event_id: '4', title: 'Sunday service' }],
      pagination: { page: 1, limit: 25, total: 1, pages: 1 },
    })
    expect(request).toHaveBeenCalledWith('/attendance', {
      headers: scopedRequestHeaders('tenant'),
      params: { page: 1, limit: 25 },
    })
  })

  it('loads actual status records for a session', async () => {
    const request = vi.spyOn(apiClient, 'get').mockResolvedValue({
      data: {
        status: true,
        data: {
          session: {
            session_id: 12,
            event_id: null,
            title: 'Sunday service',
            session_date: '2026-12-01',
            type: 'Service',
          },
          records: [{
            record_id: 5,
            member_id: 3,
            first_name: 'Ada',
            last_name: 'Lovelace',
            email: 'ada@example.com',
            status: 'present',
            created_at: '2026-12-01 10:05:00',
            updated_at: null,
          }],
        },
      },
    } as AxiosResponse)

    await expect(getAttendanceSession('12')).resolves.toMatchObject({
      session: { session_id: '12' },
      records: [{ record_id: '5', member_id: '3', status: 'present' }],
    })
    expect(request).toHaveBeenCalledWith('/attendance/session/12', {
      headers: scopedRequestHeaders('tenant'),
    })
  })

  it('creates event-linked sessions and marks supported status records', async () => {
    const post = vi.spyOn(apiClient, 'post')
      .mockResolvedValueOnce({
        data: {
          status: true,
          data: {
            session_id: 'session-12',
            event_id: 'event-4',
            title: ' Sunday service ',
            session_date: '2026-12-01',
            type: ' Service ',
          },
        },
      } as AxiosResponse)
      .mockResolvedValueOnce({
        data: { status: true, message: 'Attendance marked' },
      } as AxiosResponse)

    await expect(createAttendanceSession({
      title: ' Sunday service ',
      session_date: '2026-12-01',
      type: ' Service ',
      event_id: 'event-4',
    })).resolves.toMatchObject({ session_id: 'session-12' })
    await markAttendance('session-12', [
      { member_id: 'member-1', status: 'present' },
      { member_id: 'member-2', status: 'excused' },
    ])

    expect(post).toHaveBeenNthCalledWith(1, '/attendance/createSession', {
      title: 'Sunday service',
      session_date: '2026-12-01',
      type: 'Service',
      event_id: 'event-4',
    }, { headers: scopedRequestHeaders('tenant') })
    expect(post).toHaveBeenNthCalledWith(2, '/attendance/mark', {
      session_id: 'session-12',
      records: [
        { member_id: 'member-1', status: 'present' },
        { member_id: 'member-2', status: 'excused' },
      ],
    }, { headers: scopedRequestHeaders('tenant') })
  })

  it('does not send an empty batch and rejects statuses outside the backend contract', async () => {
    const post = vi.spyOn(apiClient, 'post')
    await expect(markAttendance('session-12', [])).rejects.toThrow(
      'Select at least one member attendance status.',
    )
    expect(post).not.toHaveBeenCalled()

    vi.spyOn(apiClient, 'get').mockResolvedValue({
      data: {
        status: true,
        data: {
          session: {
            session_id: 'session-12',
            event_id: null,
            title: 'Sunday service',
            session_date: '2026-12-01',
            type: 'Service',
          },
          records: [{
            member_id: 'member-1',
            status: 'late',
          }],
        },
      },
    } as AxiosResponse)
    await expect(getAttendanceSession('session-12')).rejects.toThrow(
      'The API returned an invalid attendance status.',
    )
  })
})
