import { apiBaseUrl, apiClient, scopedRequestHeaders } from '../../shared/api/api-client'
import { unwrapApiResponse } from '../../shared/api/api-response'

export const eventsQueryKey = ['tenant-events'] as const

export type EventStatus = 'scheduled' | 'ongoing' | 'completed' | 'cancelled'

const eventStatuses: EventStatus[] = ['scheduled', 'ongoing', 'completed', 'cancelled']

export interface EventRecord {
  event_id: string
  title: string
  description: string | null
  event_date: string
  end_date?: string | null
  location: string | null
  type: string
  status: EventStatus | null
  max_attendees?: number | null
  image_url?: string | null
  organization_name?: string | null
  organization_location?: string | null
  organization_website?: string | null
  organization_contact_email?: string | null
  organization_contact_phone?: string | null
}

export interface EventPage {
  events: EventRecord[]
  pagination: {
    page: number
    limit: number
    total: number
    pages: number
  }
}

export interface EventInput {
  title: string
  event_date: string
  type: string
  location: string
  description: string
  flyer?: File | null
}

export interface EventUpdateInput extends EventInput {
  status: EventStatus
}

export interface EventAttendee {
  attendance_id: string | null
  event_id: string
  member_id: string
  first_name: string
  last_name: string
  email: string | null
  status: 'checked_in'
  created_at: string | null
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

function normalizeImageUrl(value: unknown): string | null {
  if (typeof value !== 'string' || !value.trim()) return null
  const raw = value.trim()
  try {
    const base = new URL(apiBaseUrl)
    base.pathname = base.pathname.replace(/\/api\/?$/, '').replace(/\/$/, '') + '/'
    return new URL(raw.startsWith('/') ? raw.slice(1) : raw, base).toString()
  } catch { return raw }
}

function parseEvent(value: unknown): EventRecord {
  if (!isRecord(value)) {
    throw new Error('The API returned an invalid event record.')
  }
  const rawStatus = value.status
  if (rawStatus !== null && rawStatus !== undefined && !eventStatuses.includes(rawStatus as EventStatus)) {
    throw new Error('The API returned an invalid event status.')
  }
  const rawMaxAttendees = value.max_attendees
  const maxAttendees =
    rawMaxAttendees === null || rawMaxAttendees === undefined
      ? null
      : Number(rawMaxAttendees)
  if (maxAttendees !== null && !Number.isFinite(maxAttendees)) {
    throw new Error('The API returned an invalid event capacity.')
  }

  return {
    event_id: requiredId(value.event_id, 'event ID'),
    title: requiredString(value.title, 'event title'),
    description: optionalString(value.description),
    event_date: requiredString(value.event_date, 'event date'),
    ...(value.end_date !== undefined ? { end_date: optionalString(value.end_date) } : {}),
    location: optionalString(value.location),
    type: typeof value.type === 'string' ? value.type : '',
    status: (rawStatus as EventStatus | null | undefined) ?? null,
    ...(rawMaxAttendees !== undefined ? { max_attendees: maxAttendees } : {}),
    ...(normalizeImageUrl(value.image_url ?? value.cover_image_url ?? value.thumbnail_url) ? { image_url: normalizeImageUrl(value.image_url ?? value.cover_image_url ?? value.thumbnail_url) } : {}),
    ...(value.organization_name !== undefined ? { organization_name: optionalString(value.organization_name) } : {}),
    ...(value.organization_location !== undefined ? { organization_location: optionalString(value.organization_location) } : {}),
    ...(value.organization_website !== undefined ? { organization_website: optionalString(value.organization_website) } : {}),
    ...(value.organization_contact_email !== undefined ? { organization_contact_email: optionalString(value.organization_contact_email) } : {}),
    ...(value.organization_contact_phone !== undefined ? { organization_contact_phone: optionalString(value.organization_contact_phone) } : {}),
  }
}

function parsePagination(value: unknown, page: number, limit: number) {
  if (!isRecord(value)) {
    throw new Error('The API response did not include event pagination metadata.')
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
    throw new Error('The API returned invalid event pagination metadata.')
  }
  return { ...result, page: result.page || page, limit: result.limit || limit }
}

function parseEventArray(value: unknown): EventRecord[] {
  if (!Array.isArray(value)) {
    throw new Error('The API returned an invalid event list.')
  }
  return value.map(parseEvent)
}

function apiDateTime(value: string): string {
  const trimmed = value.trim()
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(trimmed)) {
    return `${trimmed.slice(0, 10)} ${trimmed.slice(11)}:00`
  }
  return trimmed.replace('T', ' ')
}

function eventPayload(input: EventInput) {
  return {
    title: input.title.trim(),
    event_date: apiDateTime(input.event_date),
    type: input.type.trim(),
    location: input.location.trim(),
    description: input.description.trim(),
  }
}

export async function getEvents(page: number, limit: number): Promise<EventPage> {
  const response = await apiClient.get('/events', {
    headers: scopedRequestHeaders('tenant'),
    params: { page, limit },
  })
  const body: unknown = response.data
  return {
    events: parseEventArray(unwrapApiResponse(response)),
    pagination: parsePagination(isRecord(body) ? body.pagination : undefined, page, limit),
  }
}

export async function getEvent(eventId: string): Promise<EventRecord> {
  const response = await apiClient.get(`/events/show/${encodeURIComponent(eventId)}`, {
    headers: scopedRequestHeaders('tenant'),
  })
  return parseEvent(unwrapApiResponse(response))
}

export async function createEvent(input: EventInput): Promise<void> {
  const body = new FormData()
  Object.entries(eventPayload(input)).forEach(([key, value]) => body.append(key, value))
  if (input.flyer) body.append('flyer', input.flyer, input.flyer.name)
  const response = await apiClient.post('/events', body, { headers: scopedRequestHeaders('tenant') })
  unwrapApiResponse(response)
}

export async function updateEvent(eventId: string, input: EventUpdateInput): Promise<EventRecord> {
  const body = new FormData()
  Object.entries({ ...eventPayload(input), status: input.status }).forEach(([key, value]) => body.append(key, value))
  if (input.flyer) body.append('flyer', input.flyer, input.flyer.name)
  const response = await apiClient.post('/events/update/' + encodeURIComponent(eventId), body, { headers: scopedRequestHeaders('tenant') })
  return parseEvent(unwrapApiResponse(response))
}

export async function getEventAttendees(eventId: string): Promise<EventAttendee[]> {
  const response = await apiClient.get(
    `/events/attendance/${encodeURIComponent(eventId)}`,
    { headers: scopedRequestHeaders('tenant') },
  )
  const body = unwrapApiResponse(response)
  if (!isRecord(body) || !Array.isArray(body.attendees)) {
    throw new Error('The API returned an invalid event attendance list.')
  }
  return body.attendees.map((value) => {
    if (!isRecord(value)) {
      throw new Error('The API returned an invalid event attendee.')
    }
    return {
      attendance_id: optionalId(value.attendance_id),
      event_id: requiredId(value.event_id, 'attendee event ID'),
      member_id: requiredId(value.member_id, 'attendee member ID'),
      first_name: typeof value.first_name === 'string' ? value.first_name : '',
      last_name: typeof value.last_name === 'string' ? value.last_name : '',
      email: optionalString(value.email),
      status: 'checked_in',
      created_at: optionalString(value.created_at),
    }
  })
}

export interface EventGuestRegistration {
  registration_id: string
  guest_name: string
  email: string | null
  phone: string | null
  status: string
  created_at: string | null
  updated_at: string | null
}

export async function getEventGuestRegistrations(eventId: string): Promise<EventGuestRegistration[]> {
  const response = await apiClient.get(
    `/events/registrations/${encodeURIComponent(eventId)}`,
    { headers: scopedRequestHeaders('tenant') },
  )
  const body = unwrapApiResponse(response)
  if (!isRecord(body) || !Array.isArray(body.registrations)) {
    throw new Error('The API returned an invalid event guest registration list.')
  }
  return body.registrations.map((value) => {
    if (!isRecord(value)) {
      throw new Error('The API returned an invalid event guest registration.')
    }
    return {
      registration_id: requiredId(value.registration_id, 'guest registration ID'),
      guest_name: requiredString(value.guest_name, 'guest name'),
      email: optionalString(value.email),
      phone: optionalString(value.phone),
      status: requiredString(value.status, 'guest registration status'),
      created_at: optionalString(value.created_at),
      updated_at: optionalString(value.updated_at),
    }
  })
}

export async function checkInEventGuest(eventId: string, registrationId: string): Promise<void> {
  const response = await apiClient.post(
    '/events/checkInGuest',
    { event_id: eventId, registration_id: registrationId },
    { headers: scopedRequestHeaders('tenant') },
  )
  unwrapApiResponse(response)
}

export async function checkInEventMember(eventId: string, memberId: string): Promise<void> {
  const response = await apiClient.post(
    '/events/checkIn',
    { event_id: eventId, member_id: memberId },
    { headers: scopedRequestHeaders('tenant') },
  )
  unwrapApiResponse(response)
}

export interface PublicEventRegistration { name: string; email: string; phone: string; date_of_birth: string }
export async function getPublicEvent(eventId: string): Promise<EventRecord> { const response = await apiClient.get('/events/publicShow/' + encodeURIComponent(eventId)); return parseEvent(unwrapApiResponse(response)) }
export async function registerForPublicEvent(eventId: string, input: PublicEventRegistration): Promise<void> { const response = await apiClient.post('/events/publicRegister', { event_id: eventId, ...input }); unwrapApiResponse(response) }

