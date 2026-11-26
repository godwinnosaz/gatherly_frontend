import type { AxiosResponse } from 'axios'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { apiClient, scopedRequestHeaders } from '../../shared/api/api-client'
import {
  createEvent,
  getAttendanceSummary,
  getBranchOverview,
  getEvent,
  getEventsReport,
  getFinanceSummary,
  getMembershipReport,
} from './dashboard-api'

describe('dashboard API contracts', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('requests membership analytics with the selected date range', async () => {
    const report = {
      start_date: '2025-11-16',
      end_date: '2026-11-16',
      total_members: 12,
      active_members: 10,
      inactive_members: 2,
      new_in_range: 3,
      join_trend: [{ month: '2026-10', new_members: 3 }],
      status_distribution: [{ status: 'active', count: 10 }],
      top_departments: [{ department_name: 'Choir', member_count: 4 }],
    }
    const request = vi.spyOn(apiClient, 'get').mockResolvedValue({
      data: { status: true, data: report },
    } as AxiosResponse)

    await expect(getMembershipReport('2025-11-16', '2026-11-16')).resolves.toEqual(report)
    expect(request).toHaveBeenCalledWith('/reports/members', {
      headers: scopedRequestHeaders('tenant'),
      params: { start_date: '2025-11-16', end_date: '2026-11-16' },
    })
  })

  it('parses upcoming events and requests event details by encoded ID', async () => {
    const reportResponse = {
      data: {
        status: true,
        data: {
          total_events: 2,
          upcoming_events_count: 1,
          past_events_count: 1,
          upcoming_events: [
            { event_id: 'event-1', title: 'Sunday service', event_date: '2026-12-01', location: 'Main hall' },
          ],
          past_events: [
            { event_id: 'event-2', title: 'Past gathering', event_date: '2026-10-01', location: 'Old hall' },
          ],
          event_attendance_summary: [{
            event_id: 'event-2',
            event_title: 'Past gathering',
            event_date: '2026-10-01',
            session_title: 'Morning session',
            present_count: 8,
            total_records: 10,
            attendance_rate: 80,
          }],
        },
      },
    } as AxiosResponse
    const detailResponse = {
      data: {
        status: true,
        data: { event_id: 'event/2', title: 'Special gathering', event_date: '2026-12-02', location: null },
      },
    } as AxiosResponse
    const request = vi.spyOn(apiClient, 'get')
      .mockResolvedValueOnce(reportResponse)
      .mockResolvedValueOnce(detailResponse)

    await expect(getEventsReport()).resolves.toMatchObject({
      upcoming_events_count: 1,
      upcoming_events: [{ event_id: 'event-1', location: 'Main hall' }],
      past_events: [{ event_id: 'event-2', title: 'Past gathering' }],
      event_attendance_summary: [{ session_title: 'Morning session', attendance_rate: 80 }],
    })
    await expect(getEvent('event/2')).resolves.toMatchObject({
      event_id: 'event/2',
      location: null,
    })
    expect(request).toHaveBeenNthCalledWith(1, '/reports/events', {
      headers: scopedRequestHeaders('tenant'),
    })
    expect(request).toHaveBeenNthCalledWith(2, '/events/show/event%2F2', {
      headers: scopedRequestHeaders('tenant'),
    })
  })

  it('parses branch overview, attendance, and finance summaries from their separate APIs', async () => {
    const branchOverview = {
      total_fellowships: 1,
      active_fellowships: 1,
      total_members: 8,
      total_attendance: 16,
      upcoming_events: 2,
      branches: [{
        branch_id: 'branch-1',
        name: 'Central',
        status: 'active',
        member_count: 8,
        upcoming_events_count: 2,
        attendance_count: 16,
      }],
      regional_breakdown: [{ region_id: 'region-1', name: 'Central region', branch_count: 1 }],
      total_regions_count: 1,
      unassigned_branches_count: 0,
    }
    const responses = [
      { data: { status: true, data: branchOverview } },
      { data: { status: true, data: { present: 6, absent: 2, excused: 0, total: 8, attendance_rate: 75 } } },
      { data: { status: true, data: { total_income: 1500, total_expense: 250, balance: 1250 } } },
    ] as AxiosResponse[]
    const request = vi.spyOn(apiClient, 'get').mockResolvedValueOnce(responses[0]!)
      .mockResolvedValueOnce(responses[1]!)
      .mockResolvedValueOnce(responses[2]!)

    await expect(getBranchOverview()).resolves.toMatchObject({
      total_members: 8,
      branches: [{ name: 'Central', member_count: 8 }],
    })
    await expect(getAttendanceSummary()).resolves.toMatchObject({ total: 8, attendance_rate: 75 })
    await expect(getFinanceSummary('branch-1')).resolves.toEqual({
      total_income: 1500,
      total_expense: 250,
      balance: 1250,
    })
    expect(request).toHaveBeenNthCalledWith(1, '/branches/overview', {
      headers: scopedRequestHeaders('tenant'),
    })
    expect(request).toHaveBeenNthCalledWith(2, '/attendance/summary', {
      headers: scopedRequestHeaders('tenant'),
    })
    expect(request).toHaveBeenNthCalledWith(3, '/finance/summary', {
      headers: scopedRequestHeaders('tenant', 'branch-1'),
    })
  })

  it('creates an event with the supported fields and tenant scope', async () => {
    const request = vi.spyOn(apiClient, 'post').mockResolvedValue({
      data: { status: true, message: 'Event scheduled' },
    } as AxiosResponse)

    await expect(createEvent({
      title: 'Community gathering',
      event_date: '2026-12-01T10:00',
      type: 'Service',
      location: 'Main hall',
      description: 'Monthly gathering',
    })).resolves.toBeUndefined()
    const payload = request.mock.calls[0]![1] as FormData
    expect(payload).toBeInstanceOf(FormData)
    expect(Object.fromEntries(payload.entries())).toEqual({
      title: 'Community gathering',
      event_date: '2026-12-01 10:00:00',
      type: 'Service',
      location: 'Main hall',
      description: 'Monthly gathering',
    })
    expect(request).toHaveBeenCalledWith(
      '/events',
      payload,
      { headers: scopedRequestHeaders('tenant') },
    )
  })

  it('rejects malformed report values rather than presenting them as zero', async () => {
    vi.spyOn(apiClient, 'get').mockResolvedValue({
      data: {
        status: true,
        data: {
          start_date: '2025-11-16',
          end_date: '2026-11-16',
          total_members: null,
        },
      },
    } as AxiosResponse)

    await expect(getMembershipReport('2025-11-16', '2026-11-16')).rejects.toThrow(
      'The API returned an invalid total member count.',
    )
  })
})
