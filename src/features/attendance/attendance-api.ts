import { apiClient, scopedRequestHeaders } from '../../shared/api/api-client'
import { unwrapApiResponse } from '../../shared/api/api-response'

export const attendanceQueryKey = ['tenant-attendance'] as const

export type AttendanceStatus = 'present' | 'absent' | 'excused'

export interface AttendanceSession {
  session_id: string
  event_id: string | null
  title: string
  session_date: string
  type: string
  created_at?: string | null
}

export interface AttendanceRecord {
  record_id: string | null
  member_id: string
  first_name: string
  last_name: string
  email: string | null
  status: AttendanceStatus
  created_at: string | null
  updated_at?: string | null
}

export interface AttendanceSessionPage {
  sessions: AttendanceSession[]
  pagination: {
    page: number
    limit: number
    total: number
    pages: number
  }
}

export interface AttendanceSessionDetails {
  session: AttendanceSession
  records: AttendanceRecord[]
}

export interface NewAttendanceSession {
  title: string
  session_date: string
  type: string
  event_id?: string
}

export interface AttendanceMark {
  member_id: string
  status: AttendanceStatus
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function requiredString(value: unknown, label: string): string {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new Error(`The API returned an invalid ${label}.`)
  }
  return value
}

function requiredId(value: unknown, label: string): string {
  if ((typeof value !== 'string' && typeof value !== 'number') || String(value).trim() === '') {
    throw new Error(`The API returned an invalid ${label}.`)
  }
  return String(value)
}

function optionalString(value: unknown): string | null {
  return typeof value === 'string' ? value : null
}

function optionalId(value: unknown): string | null {
  return typeof value === 'string' || typeof value === 'number' ? String(value) : null
}

function parseSession(value: unknown): AttendanceSession {
  if (!isRecord(value)) {
    throw new Error('The API returned an invalid attendance session.')
  }
  return {
    session_id: requiredId(value.session_id, 'attendance session ID'),
    event_id: optionalId(value.event_id),
    title: requiredString(value.title, 'attendance session title'),
    session_date: requiredString(value.session_date, 'attendance session date'),
    type: requiredString(value.type, 'attendance session type'),
    ...(value.created_at !== undefined ? { created_at: optionalString(value.created_at) } : {}),
  }
}

function parsePagination(value: unknown, page: number, limit: number) {
  if (!isRecord(value)) {
    throw new Error('The API response did not include attendance pagination metadata.')
  }
  const result = {
    page: Number(value.page),
    limit: Number(value.limit),
    total: Number(value.total),
    pages: Number(value.pages),
  }
  if (
    !Number.isInteger(result.page) ||
    !Number.isInteger(result.limit) ||
    !Number.isInteger(result.total) ||
    !Number.isInteger(result.pages) ||
    result.page < 1 ||
    result.limit < 1 ||
    result.total < 0 ||
    result.pages < 1
  ) {
    throw new Error('The API returned invalid attendance pagination metadata.')
  }
  return { ...result, page: result.page || page, limit: result.limit || limit }
}

function parseRecord(value: unknown): AttendanceRecord {
  if (!isRecord(value)) {
    throw new Error('The API returned an invalid attendance record.')
  }
  const status = value.status
  if (!['present', 'absent', 'excused'].includes(String(status))) {
    throw new Error('The API returned an invalid attendance status.')
  }
  return {
    record_id: optionalId(value.record_id),
    member_id: requiredId(value.member_id, 'attendance member ID'),
    first_name: typeof value.first_name === 'string' ? value.first_name : '',
    last_name: typeof value.last_name === 'string' ? value.last_name : '',
    email: optionalString(value.email),
    status: status as AttendanceStatus,
    created_at: optionalString(value.created_at),
    ...(value.updated_at !== undefined ? { updated_at: optionalString(value.updated_at) } : {}),
  }
}

export async function getAttendanceSessions(
  page: number,
  limit: number,
): Promise<AttendanceSessionPage> {
  const response = await apiClient.get('/attendance', {
    headers: scopedRequestHeaders('tenant'),
    params: { page, limit },
  })
  const body: unknown = response.data
  const sessions = unwrapApiResponse(response)
  if (!Array.isArray(sessions)) {
    throw new Error('The API returned an invalid attendance session list.')
  }
  return {
    sessions: sessions.map(parseSession),
    pagination: parsePagination(isRecord(body) ? body.pagination : undefined, page, limit),
  }
}

export async function getAttendanceSession(sessionId: string): Promise<AttendanceSessionDetails> {
  const response = await apiClient.get(
    `/attendance/session/${encodeURIComponent(sessionId)}`,
    { headers: scopedRequestHeaders('tenant') },
  )
  const details = unwrapApiResponse(response)
  if (!isRecord(details) || !Array.isArray(details.records)) {
    throw new Error('The API returned invalid attendance session details.')
  }
  return {
    session: parseSession(details.session),
    records: details.records.map(parseRecord),
  }
}

export async function createAttendanceSession(
  input: NewAttendanceSession,
): Promise<AttendanceSession> {
  const response = await apiClient.post(
    '/attendance/createSession',
    {
      title: input.title.trim(),
      session_date: input.session_date,
      type: input.type.trim(),
      ...(input.event_id?.trim() ? { event_id: input.event_id.trim() } : {}),
    },
    { headers: scopedRequestHeaders('tenant') },
  )
  return parseSession(unwrapApiResponse(response))
}

export async function markAttendance(
  sessionId: string,
  records: AttendanceMark[],
): Promise<void> {
  if (records.length === 0) {
    throw new Error('Select at least one member attendance status.')
  }
  const response = await apiClient.post(
    '/attendance/mark',
    { session_id: sessionId, records },
    { headers: scopedRequestHeaders('tenant') },
  )
  unwrapApiResponse(response)
}
