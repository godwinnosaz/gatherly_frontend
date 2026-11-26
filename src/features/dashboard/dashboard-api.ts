import { apiClient, scopedRequestHeaders } from '../../shared/api/api-client'
import { unwrapApiResponse } from '../../shared/api/api-response'
import { createEvent as createEventRecord } from '../events/events-api'
import { getFinanceSummary, type FinanceSummary } from '../finance/finance-api'

export { getFinanceSummary }
export type { FinanceSummary }

export const dashboardQueryKey = ['organization-dashboard'] as const

export interface MembershipTrendPoint {
  month: string
  new_members: number
}

export interface DepartmentMembershipSummary {
  department_name: string
  member_count: number
}

export interface MembershipReport {
  start_date: string
  end_date: string
  total_members: number
  active_members: number
  inactive_members: number
  new_in_range: number
  join_trend: MembershipTrendPoint[]
  status_distribution: { status: string; count: number }[]
  top_departments: DepartmentMembershipSummary[]
}

export interface DashboardEvent {
  event_id: string
  title: string
  event_date: string
  location: string | null
  description?: string | null
  type?: string | null
  status?: string | null
}

export interface EventsReport {
  total_events: number
  upcoming_events_count: number
  past_events_count: number
  upcoming_events: DashboardEvent[]
  past_events: DashboardEvent[]
  event_attendance_summary: EventAttendanceSummary[]
}

export interface EventAttendanceSummary {
  event_id: string
  event_title: string
  event_date: string
  session_title: string
  present_count: number
  total_records: number
  attendance_rate: number
}

export interface BranchSummary {
  branch_id: string
  name: string
  status: string
  member_count: number
  upcoming_events_count: number
  attendance_count: number
}

export interface BranchOverview {
  total_fellowships: number
  active_fellowships: number
  total_members: number
  total_attendance: number
  upcoming_events: number
  branches: BranchSummary[]
  regional_breakdown: { region_id: string; name: string; branch_count: number }[]
  total_regions_count: number
  unassigned_branches_count: number
}

export interface AttendanceSummary {
  present: number
  absent: number
  excused: number
  total: number
  attendance_rate: number
}

export interface NewEventInput {
  title: string
  event_date: string
  type: string
  location: string
  description: string
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function record(value: unknown, label: string): Record<string, unknown> {
  if (!isRecord(value)) {
    throw new Error(`The API returned an invalid ${label}.`)
  }
  return value
}

function string(value: unknown, label: string): string {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new Error(`The API returned an invalid ${label}.`)
  }
  return value
}

function number(value: unknown, label: string): number {
  const parsed = typeof value === 'number' ? value : Number(value)
  if (value === null || value === undefined || value === '' || !Number.isFinite(parsed)) {
    throw new Error(`The API returned an invalid ${label}.`)
  }
  return parsed
}

function array(value: unknown, label: string): unknown[] {
  if (!Array.isArray(value)) {
    throw new Error(`The API returned an invalid ${label}.`)
  }
  return value
}

function parseEvent(value: unknown): DashboardEvent {
  const event = record(value, 'event record')
  return {
    event_id: string(event.event_id, 'event ID'),
    title: string(event.title, 'event title'),
    event_date: string(event.event_date, 'event date'),
    location: typeof event.location === 'string' ? event.location : null,
    description: typeof event.description === 'string' ? event.description : null,
    type: typeof event.type === 'string' ? event.type : null,
    status: typeof event.status === 'string' ? event.status : null,
  }
}

export async function getMembershipReport(
  startDate: string,
  endDate: string,
): Promise<MembershipReport> {
  const response = await apiClient.get('/reports/members', {
    headers: scopedRequestHeaders('tenant'),
    params: { start_date: startDate, end_date: endDate },
  })
  const report = record(unwrapApiResponse(response), 'membership report')
  return {
    start_date: string(report.start_date, 'report start date'),
    end_date: string(report.end_date, 'report end date'),
    total_members: number(report.total_members, 'total member count'),
    active_members: number(report.active_members, 'active member count'),
    inactive_members: number(report.inactive_members, 'inactive member count'),
    new_in_range: number(report.new_in_range, 'new member count'),
    join_trend: array(report.join_trend, 'membership trend').map((point) => {
      const trend = record(point, 'membership trend point')
      return {
        month: string(trend.month, 'membership trend month'),
        new_members: number(trend.new_members, 'membership trend count'),
      }
    }),
    status_distribution: array(report.status_distribution, 'membership status distribution').map((item) => {
      const distribution = record(item, 'membership status entry')
      return {
        status: string(distribution.status, 'membership status'),
        count: number(distribution.count, 'membership status count'),
      }
    }),
    top_departments: array(report.top_departments, 'department membership summary').map((item) => {
      const department = record(item, 'department summary')
      return {
        department_name: string(department.department_name, 'department name'),
        member_count: number(department.member_count, 'department member count'),
      }
    }),
  }
}

export async function getEventsReport(): Promise<EventsReport> {
  const response = await apiClient.get('/reports/events', {
    headers: scopedRequestHeaders('tenant'),
  })
  const report = record(unwrapApiResponse(response), 'events report')
  const attendanceRows = array(report.event_attendance_summary, 'event attendance summary')
  return {
    total_events: number(report.total_events, 'total event count'),
    upcoming_events_count: number(report.upcoming_events_count, 'upcoming event count'),
    past_events_count: number(report.past_events_count, 'past event count'),
    upcoming_events: array(report.upcoming_events, 'upcoming event list').map(parseEvent),
    past_events: array(report.past_events, 'past event list').map(parseEvent),
    event_attendance_summary: attendanceRows.map((item) => {
      const attendance = record(item, 'event attendance summary row')
      return {
        event_id: string(attendance.event_id, 'event attendance ID'),
        event_title: string(attendance.event_title, 'event attendance title'),
        event_date: string(attendance.event_date, 'event attendance date'),
        session_title: string(attendance.session_title, 'attendance session title'),
        present_count: number(attendance.present_count, 'event present count'),
        total_records: number(attendance.total_records, 'event attendance record count'),
        attendance_rate: number(attendance.attendance_rate, 'event attendance rate'),
      }
    }),
  }
}

export async function getEvent(eventId: string): Promise<DashboardEvent> {
  const response = await apiClient.get(`/events/show/${encodeURIComponent(eventId)}`, {
    headers: scopedRequestHeaders('tenant'),
  })
  return parseEvent(unwrapApiResponse(response))
}

export async function getBranchOverview(): Promise<BranchOverview> {
  const response = await apiClient.get('/branches/overview', {
    headers: scopedRequestHeaders('tenant'),
  })
  const overview = record(unwrapApiResponse(response), 'branch overview')
  return {
    total_fellowships: number(overview.total_fellowships, 'accessible branch count'),
    active_fellowships: number(overview.active_fellowships, 'active branch count'),
    total_members: number(overview.total_members, 'branch member count'),
    total_attendance: number(overview.total_attendance, 'branch attendance count'),
    upcoming_events: number(overview.upcoming_events, 'branch upcoming event count'),
    branches: array(overview.branches, 'branch overview list').map((item) => {
      const branch = record(item, 'branch summary')
      return {
        branch_id: string(branch.branch_id, 'branch ID'),
        name: string(branch.name, 'branch name'),
        status: string(branch.status, 'branch status'),
        member_count: number(branch.member_count, 'branch member count'),
        upcoming_events_count: number(branch.upcoming_events_count, 'branch event count'),
        attendance_count: number(branch.attendance_count, 'branch attendance count'),
      }
    }),
    regional_breakdown: array(overview.regional_breakdown, 'regional branch distribution').map((item) => {
      const region = record(item, 'region summary')
      return {
        region_id: string(region.region_id, 'region ID'),
        name: string(region.name, 'region name'),
        branch_count: number(region.branch_count, 'regional branch count'),
      }
    }),
    total_regions_count: number(overview.total_regions_count, 'region count'),
    unassigned_branches_count: number(overview.unassigned_branches_count, 'unassigned branch count'),
  }
}

export async function getAttendanceSummary(): Promise<AttendanceSummary> {
  const response = await apiClient.get('/attendance/summary', {
    headers: scopedRequestHeaders('tenant'),
  })
  const summary = record(unwrapApiResponse(response), 'attendance summary')
  return {
    present: number(summary.present, 'present attendance count'),
    absent: number(summary.absent, 'absent attendance count'),
    excused: number(summary.excused, 'excused attendance count'),
    total: number(summary.total, 'total attendance count'),
    attendance_rate: number(summary.attendance_rate, 'attendance rate'),
  }
}

export async function createEvent(input: NewEventInput): Promise<void> {
  await createEventRecord(input)
}
