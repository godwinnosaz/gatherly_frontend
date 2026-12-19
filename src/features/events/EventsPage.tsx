import { zodResolver } from '@hookform/resolvers/zod'
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Edit2,
  Plus,
  Search,
  UserCheck,
  UsersRound,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { z } from 'zod'
import { ApiError } from '../../shared/api/api-error'
import { useTenantAuth } from '../../shared/auth/AuthProviders'
import { hasTenantPermission } from '../../shared/auth/tenant-access'
import { Badge } from '../../shared/components/Badge'
import { Button } from '../../shared/components/Button'
import { EmptyState, ErrorState, LoadingIndicator } from '../../shared/components/Feedback'
import { Input, Select } from '../../shared/components/FormControls'
import { Modal } from '../../shared/components/Modal'
import { PageHeader } from '../../shared/components/PageHeader'
import {
  getMembers,
  membersQueryKey,
} from '../members/members-api'
import { dashboardQueryKey } from '../dashboard/dashboard-api'
import {
  checkInEventGuest,
  checkInEventMember,
  createEvent,
  eventsQueryKey,
  getEvent,
  getEventAttendees,
  getEventGuestRegistrations,
  getEvents,
  updateEvent,
  type EventAttendee,
  type EventInput,
  type EventRecord,
  type EventStatus,
  type EventUpdateInput,
} from './events-api'

const pageSize = 25
const statuses: EventStatus[] = ['scheduled', 'ongoing', 'completed', 'cancelled']

const eventFormSchema = z.object({
  title: z.string().trim().min(1, 'Enter an event title.').max(255, 'Use 255 characters or fewer.'),
  event_date: z.string().min(1, 'Choose an event date and time.'),
  type: z.string().trim().min(1, 'Enter an event type.').max(100, 'Use 100 characters or fewer.'),
  location: z.string().max(255, 'Use 255 characters or fewer.'),
  description: z.string(),
  status: z.enum(['scheduled', 'ongoing', 'completed', 'cancelled']),
})

type EventFormValues = z.infer<typeof eventFormSchema>

function errorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.statusCode === 401) return 'Your session has expired. Sign in again to continue.'
    if (error.statusCode === 403) return 'Your account is not authorized to perform this action.'
    return error.message
  }
  return error instanceof Error ? error.message : 'The request could not be completed.'
}

function dateTimeInput(value: string): string {
  return value.replace(' ', 'T').slice(0, 16)
}

function formatEventDate(value: string): string {
  const parsed = new Date(value.includes('T') ? value : `${value.replace(' ', 'T')}`)
  return Number.isNaN(parsed.getTime())
    ? value
    : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(parsed)
}

async function sharePublicEvent(event: EventRecord): Promise<'shared' | 'copied' | 'cancelled'> {
  const url = new URL('/events/' + encodeURIComponent(event.event_id), window.location.origin).toString()
  if (typeof navigator.share === 'function') {
    try {
      await navigator.share({ title: event.title, text: 'Join us for ' + event.title, url })
      return 'shared'
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') return 'cancelled'
      // Fall through to clipboard when native sharing is unavailable or fails.
    }
  }
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(url)
      return 'copied'
    }
  } catch {
    // Use the legacy selection-based fallback below.
  }
  const field = document.createElement('textarea')
  field.value = url
  field.setAttribute('readonly', '')
  field.style.position = 'fixed'
  field.style.opacity = '0'
  document.body.appendChild(field)
  field.select()
  const copied = document.execCommand('copy')
  document.body.removeChild(field)
  if (!copied) throw new Error('Your browser could not copy the event link. Copy this URL from the address bar instead: ' + url)
  return 'copied'
}
function eventStatusTone(status: EventStatus | null): 'brand' | 'neutral' | 'warning' | 'danger' {
  if (status === 'scheduled') return 'brand'
  if (status === 'ongoing') return 'warning'
  if (status === 'cancelled') return 'danger'
  return 'neutral'
}

function EventForm({
  event,
  disabled,
  onCancel,
  onSubmit,
}: {
  event?: EventRecord
  disabled: boolean
  onCancel: () => void
  onSubmit: (values: EventFormValues & { flyer?: File | null }) => void
}) {
  const [flyer, setFlyer] = useState<File | null>(null)
  const [flyerPreview, setFlyerPreview] = useState<string | null>(null)
  const [flyerError, setFlyerError] = useState('')
  useEffect(() => () => { if (flyerPreview) URL.revokeObjectURL(flyerPreview) }, [flyerPreview])
  const {
    formState: { errors },
    handleSubmit,
    register,
  } = useForm<EventFormValues>({
    resolver: zodResolver(eventFormSchema),
    defaultValues: {
      title: event?.title ?? '',
      event_date: event ? dateTimeInput(event.event_date) : '',
      type: event?.type || 'Service',
      location: event?.location ?? '',
      description: event?.description ?? '',
      status: event?.status ?? 'scheduled',
    },
  })

  return (
    <form className="gatherly-form" noValidate onSubmit={handleSubmit((values) => onSubmit({ ...values, flyer }))}>
      <div className="gatherly-form__grid">
        <Input
          autoComplete="off"
          error={errors.title?.message}
          id="event-title"
          label="Event title"
          maxLength={255}
          {...register('title')}
        />
        <Input
          error={errors.event_date?.message}
          id="event-date"
          label="Date and time"
          type="datetime-local"
          {...register('event_date')}
        />
        <Input
          error={errors.type?.message}
          id="event-type"
          label="Event type"
          maxLength={100}
          {...register('type')}
        />
        <Input
          error={errors.location?.message}
          id="event-location"
          label="Location"
          maxLength={255}
          {...register('location')}
        />
        {event ? (
          <Select id="event-status" label="Status" {...register('status')}>
            {statuses.map((status) => <option key={status} value={status}>{status}</option>)}
          </Select>
        ) : null}
        <div className="event-form__flyer form-control gatherly-form__wide">
          <span className="event-form__label">Event flyer <span className="event-form__optional">Optional - JPEG, PNG or WebP - Max 5 MB</span></span>
          <label className="event-flyer-upload">
            <input accept="image/jpeg,image/png,image/webp" type="file" onChange={(e) => { const file = e.target.files?.[0] ?? null; if (flyerPreview) URL.revokeObjectURL(flyerPreview); if (file && file.size > 5 * 1024 * 1024) { setFlyer(null); setFlyerPreview(null); setFlyerError('The flyer must be 5 MB or smaller.'); e.target.value = ''; return } if (file && !['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) { setFlyer(null); setFlyerPreview(null); setFlyerError('Choose a JPEG, PNG, or WebP image.'); e.target.value = ''; return } setFlyerError(''); setFlyer(file); setFlyerPreview(file ? URL.createObjectURL(file) : null) }} />
            <span className="event-flyer-upload__icon"><CalendarDays aria-hidden="true" size={22} /></span>
            <strong>{flyer ? flyer.name : 'Choose an event flyer'}</strong>
            <small>{flyer ? 'Select another image to replace this file' : 'Select an image from your device'}</small>
          </label>
          {flyerError ? <small className="form-control__error" role="alert">{flyerError}</small> : null}
          {(flyerPreview || event?.image_url) ? <div className="event-flyer-preview-wrap"><img className="event-flyer-preview" src={flyerPreview || event?.image_url || ''} alt="Event flyer preview" />{flyer ? <button className="event-flyer-clear" type="button" onClick={() => { if (flyerPreview) URL.revokeObjectURL(flyerPreview); setFlyer(null); setFlyerPreview(null) }}>Remove selected image</button> : null}</div> : null}
        </div>
<label className="form-control gatherly-form__wide">
          <span>Description</span>
          <textarea className="form-control__input" rows={4} {...register('description')} />
        </label>
      </div>
      <div className="gatherly-form__actions">
        <Button onClick={onCancel} type="button" variant="secondary">Cancel</Button>
        <Button disabled={disabled} type="submit">
          {disabled ? 'Saving…' : event ? 'Save changes' : 'Create event'}
        </Button>
      </div>
    </form>
  )
}

function EventAttendeeList({ attendees }: { attendees: EventAttendee[] }) {
  if (attendees.length === 0) {
    return (
      <EmptyState
        title="No member check-ins yet"
        description="The event attendance endpoint returned no checked-in members."
      />
    )
  }
  return (
    <ul className="event-attendee-list">
      {attendees.map((attendee) => (
        <li key={attendee.attendance_id ?? `${attendee.event_id}-${attendee.member_id}`}>
          <div>
            <strong>{`${attendee.first_name} ${attendee.last_name}`.trim() || 'Member'}</strong>
            {attendee.email ? <span>{attendee.email}</span> : null}
          </div>
          <Badge tone="brand">Checked in</Badge>
        </li>
      ))}
    </ul>
  )
}

export function EventsPage() {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const { eventId = '' } = useParams()
  const { user } = useTenantAuth()
  const canManageEvents = hasTenantPermission(user, 'events.create')
  const canCheckIn = hasTenantPermission(user, 'events.checkin')
  const canManageAttendance = hasTenantPermission(user, 'attendance.mark') || hasTenantPermission(user, 'attendance.create')
  const [page, setPage] = useState(1)
  const [createOpen, setCreateOpen] = useState(false)
  const [editOpen, setEditOpen] = useState(false)
  const [memberSearchInput, setMemberSearchInput] = useState('')
  const [memberSearch, setMemberSearch] = useState('')
  const [checkInOpen, setCheckInOpen] = useState(false)
  const [notice, setNotice] = useState('')
  const [clockNow, setClockNow] = useState(() => Date.now())
  const [actionError, setActionError] = useState('')
  const [pendingCancellation, setPendingCancellation] = useState<{
    eventId: string
    input: EventUpdateInput
  } | null>(null)

  useEffect(() => {
    const clock = window.setInterval(() => setClockNow(Date.now()), 30000)
    return () => window.clearInterval(clock)
  }, [])

  useEffect(() => {
    const timer = window.setTimeout(() => setMemberSearch(memberSearchInput.trim()), 250)
    return () => window.clearTimeout(timer)
  }, [memberSearchInput])

  const eventsQuery = useQuery({
    queryKey: [...eventsQueryKey, { page, limit: pageSize }],
    queryFn: () => getEvents(page, pageSize),
  })
  const eventDetailsQuery = useQuery({
    queryKey: [...eventsQueryKey, 'detail', eventId],
    queryFn: () => getEvent(eventId),
    enabled: Boolean(eventId),
  })
  const attendeesQuery = useQuery({
    queryKey: [...eventsQueryKey, 'attendees', eventId],
    queryFn: () => getEventAttendees(eventId),
    enabled: Boolean(eventId) && canCheckIn,
  })
  const guestRegistrationsQuery = useQuery({
    queryKey: [...eventsQueryKey, 'guest-registrations', eventId],
    queryFn: () => getEventGuestRegistrations(eventId),
    enabled: Boolean(eventId) && canCheckIn,
  })
  const checkInMembersQuery = useQuery({
    queryKey: [...membersQueryKey, 'event-check-in', eventId, memberSearch],
    queryFn: () => getMembers({
      page: 1,
      limit: 10,
      search: memberSearch,
      status: 'all',
      branchId: '',
    }),
    enabled: Boolean(eventId) && canCheckIn && checkInOpen,
  })

  async function invalidateEventData() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: eventsQueryKey }),
      queryClient.invalidateQueries({ queryKey: [...dashboardQueryKey, 'events'] }),
    ])
  }

  const createMutation = useMutation({
    mutationFn: createEvent,
    onSuccess: invalidateEventData,
  })
  const updateMutation = useMutation({
    mutationFn: ({ id, input }: { id: string; input: EventUpdateInput }) => updateEvent(id, input),
    onSuccess: invalidateEventData,
  })
  const checkInMutation = useMutation({
    mutationFn: (memberId: string) => checkInEventMember(eventId, memberId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: [...eventsQueryKey, 'attendees', eventId] })
    },
  })
  const guestCheckInMutation = useMutation({
    mutationFn: (registrationId: string) => checkInEventGuest(eventId, registrationId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: [...eventsQueryKey, 'guest-registrations', eventId] })
    },
  })

  async function submitCreate(values: EventFormValues & { flyer?: File | null }) {
    setActionError('')
    setNotice('')
    const input: EventInput = {
      title: values.title,
      event_date: values.event_date,
      type: values.type,
      location: values.location,
      description: values.description,
      flyer: values.flyer ?? null,
    }
    try {
      await createMutation.mutateAsync(input)
      setCreateOpen(false)
      setNotice('The event was created.')
    } catch (error) {
      setActionError(errorMessage(error))
    }
  }

  async function submitUpdate(values: EventFormValues & { flyer?: File | null }) {
    if (!eventId) return
    setActionError('')
    setNotice('')
    const input: EventUpdateInput = {
      title: values.title,
      event_date: values.event_date,
      type: values.type,
      location: values.location,
      description: values.description,
      status: values.status,
      flyer: values.flyer ?? null,
    }
    if (input.status === 'cancelled' && eventDetailsQuery.data?.status !== 'cancelled') {
      setPendingCancellation({ eventId, input })
      return
    }
    await runUpdate(eventId, input)
  }

  async function runUpdate(id: string, input: EventUpdateInput) {
    setActionError('')
    setNotice('')
    try {
      await updateMutation.mutateAsync({ id, input })
      setEditOpen(false)
      setPendingCancellation(null)
      setNotice('The event was updated.')
    } catch (error) {
      setActionError(errorMessage(error))
    }
  }

  async function checkIn(memberId: string) {
    setActionError('')
    setNotice('')
    try {
      await checkInMutation.mutateAsync(memberId)
      setNotice('The member was checked in.')
    } catch (error) {
      setActionError(errorMessage(error))
    }
  }

  async function checkInGuest(registrationId: string) {
    setActionError('')
    setNotice('')
    try {
      await guestCheckInMutation.mutateAsync(registrationId)
      setNotice('The guest was checked in.')
    } catch (error) {
      setActionError(errorMessage(error))
    }
  }

  const event = eventDetailsQuery.data
  const checkInOpensAt = event ? new Date(event.event_date.replace(' ', 'T')).getTime() : null
  const checkInClosesAt = checkInOpensAt !== null ? checkInOpensAt + 4 * 60 * 60 * 1000 : null
  const memberCheckInAvailable = checkInOpensAt !== null && checkInClosesAt !== null && Number.isFinite(checkInOpensAt) && clockNow >= checkInOpensAt && clockNow <= checkInClosesAt
  const checkedInIds = new Set((attendeesQuery.data ?? []).map((attendee) => attendee.member_id))

  return (
    <div className="events-page">
      <PageHeader
        title="Events"
        description="Events are listed from your organization’s API data. Search and server-side filters are not available."
        action={
          <div className="gatherly-page-actions">
            {canManageEvents ? (
              <Button onClick={() => setCreateOpen(true)} type="button">
                <Plus aria-hidden="true" size={16} />
                Create event
              </Button>
            ) : null}
          </div>
        }
      />

      {notice ? <div className="gatherly-notice" role="status">{notice}</div> : null}
      {actionError ? <div className="gatherly-error" role="alert">{actionError}</div> : null}

      <section aria-label="Event directory" className="card card--padded events-directory">
        <div className="gatherly-section-heading">
          <div>
            <h2>Organization events</h2>
            <p>The API returns events ordered by date, newest first. Showing one server-paginated page at a time.</p>
          </div>
          <CalendarDays aria-hidden="true" size={20} />
        </div>
        {eventsQuery.error ? (
          <ErrorState
            title={eventsQuery.error instanceof ApiError && eventsQuery.error.statusCode === 403 ? 'Access restricted' : 'Unable to load events'}
            message={errorMessage(eventsQuery.error)}
            action={<Button onClick={() => void eventsQuery.refetch()} type="button" variant="secondary">Retry</Button>}
          />
        ) : eventsQuery.isLoading ? (
          <LoadingIndicator label="Loading events" />
        ) : eventsQuery.data?.events.length ? (
          <>
            <div className="event-list">
              {eventsQuery.data.events.map((item) => (
                <article className="event-card" key={item.event_id}>
                  <div className="event-card__main">
                    <div className="event-card__meta">
                      <time dateTime={item.event_date}>
                        <CalendarDays aria-hidden="true" size={15} />
                        {formatEventDate(item.event_date)}
                      </time>
                      {item.status ? <Badge tone={eventStatusTone(item.status)}>{item.status}</Badge> : null}
                    </div>
                    <h3>{item.title}</h3>
                    <p>{item.type || 'Event type not provided'}{item.location ? ` · ${item.location}` : ''}</p>
                  </div>
                  <Button
                    onClick={() => navigate(`/app/events/${encodeURIComponent(item.event_id)}`)}
                    type="button"
                    variant="secondary"
                  >
                    View details
                  </Button>
                </article>
              ))}
            </div>
            <div aria-label="Event pagination" className="gatherly-pagination">
              <span>
                Showing page {eventsQuery.data.pagination.page} of {eventsQuery.data.pagination.pages}
                {' '}({eventsQuery.data.pagination.total} events)
              </span>
              <div>
                <Button
                  disabled={page <= 1 || eventsQuery.isFetching}
                  onClick={() => setPage((current) => Math.max(1, current - 1))}
                  type="button"
                  variant="secondary"
                >
                  <ChevronLeft aria-hidden="true" size={16} /> Previous
                </Button>
                <Button
                  disabled={page >= eventsQuery.data.pagination.pages || eventsQuery.isFetching}
                  onClick={() => setPage((current) => current + 1)}
                  type="button"
                  variant="secondary"
                >
                  Next <ChevronRight aria-hidden="true" size={16} />
                </Button>
              </div>
            </div>
          </>
        ) : eventsQuery.data ? (
          <EmptyState
            title="No events found"
            description="The API returned no events for this page."
            action={canManageEvents ? <Button onClick={() => setCreateOpen(true)} type="button">Create an event</Button> : undefined}
          />
        ) : (
          <p className="gatherly-muted">Event data is unavailable.</p>
        )}
      </section>

      {eventId ? (
        <Modal className="modal--event-details" onClose={() => navigate("/app/events")} open={Boolean(eventId) && !editOpen} title={event?.title ?? "Event details"}>
          {eventDetailsQuery.error ? (
            <ErrorState
              title={eventDetailsQuery.error instanceof ApiError && eventDetailsQuery.error.statusCode === 403 ? 'Access restricted' : 'Unable to load event'}
              message={errorMessage(eventDetailsQuery.error)}
              action={
                <div className="gatherly-page-actions">
                  <Button onClick={() => void eventDetailsQuery.refetch()} type="button" variant="secondary">Retry</Button>
                  <Button onClick={() => navigate('/app/events')} type="button" variant="ghost">Close</Button>
                </div>
              }
            />
          ) : eventDetailsQuery.isLoading ? (
            <LoadingIndicator label="Loading event details" />
          ) : event ? (
            <>
              <div className="gatherly-section-heading">
                <div>
                  <h2>Event overview</h2>
                  <p>{event.type || 'Event type not provided'}{event.location ? ` ? ${event.location}` : ''}</p>
                </div>
                {event.status ? <Badge tone={eventStatusTone(event.status)}>{event.status}</Badge> : null}
              </div>
              {event.image_url ? <img className="event-details__flyer" src={event.image_url} alt={event.title + " flyer"} /> : null}
              <dl className="event-details__grid">
                <div><dt>Date</dt><dd>{formatEventDate(event.event_date)}</dd></div>
                <div><dt>Location</dt><dd>{event.location || 'Not provided'}</dd></div>
                {event.end_date ? <div><dt>End date</dt><dd>{formatEventDate(event.end_date)}</dd></div> : null}
                {event.max_attendees !== undefined && event.max_attendees !== null
                  ? <div><dt>Maximum attendees</dt><dd>{event.max_attendees}</dd></div>
                  : null}
                <div className="event-details__wide"><dt>Description</dt><dd>{event.description || 'Not provided'}</dd></div>
              </dl>
              <div className="gatherly-page-actions">
                <Button onClick={() => void sharePublicEvent(event).then((result) => { if (result === "copied") setNotice("Public event link copied."); else if (result === "shared") setNotice("Event share opened."); }).catch((error: unknown) => setActionError(error instanceof Error ? error.message : "Unable to share this event."))} type="button" variant="secondary">Share event link</Button>
                {canManageEvents ? (
                  <Button onClick={() => setEditOpen(true)} type="button" variant="secondary">
                    <Edit2 aria-hidden="true" size={16} />
                    Edit event
                  </Button>
                ) : null}
                {canManageAttendance ? (
                  <Link className="button button--secondary" to={`/app/attendance?eventId=${encodeURIComponent(event.event_id)}`}>
                    <ClipboardCheck aria-hidden="true" size={16} />
                    Manage attendance
                  </Link>
                ) : null}
                <Button onClick={() => navigate('/app/events')} type="button" variant="ghost">Close details</Button>
              </div>

              {canCheckIn ? (
                <>
                <section aria-label="Event check-ins" className="event-checkins">
                  <div className="gatherly-section-heading">
                    <div>
                      <h3>Member check-ins</h3>
                      <p>These are the checked-in records returned by the event attendance endpoint.</p>
                    </div>
                    <UsersRound aria-hidden="true" size={20} />
                  </div>
                  {attendeesQuery.error ? (
                    <ErrorState
                      title="Unable to load check-ins"
                      message={errorMessage(attendeesQuery.error)}
                      action={<Button onClick={() => void attendeesQuery.refetch()} type="button" variant="secondary">Retry</Button>}
                    />
                  ) : attendeesQuery.isLoading ? (
                    <LoadingIndicator label="Loading event check-ins" />
                  ) : (
                    <>
                      <p className="gatherly-summary">
                        <strong>{attendeesQuery.data?.length ?? 0}</strong> checked-in members
                      </p>
                      <EventAttendeeList attendees={attendeesQuery.data ?? []} />
                      {!memberCheckInAvailable ? <p className="gatherly-muted" >{checkInOpensAt !== null && Number.isFinite(checkInOpensAt) ? 'Member check-in opens at ' + new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(checkInOpensAt)) + ' and closes four hours later.' : 'The event start time is invalid. Member check-in is unavailable.'}</p> : null}
                      <p className="gatherly-muted">{memberCheckInAvailable ? "Check-in is open for this event." : checkInOpensAt !== null && clockNow < checkInOpensAt ? "Check-in is unavailable until the event start time." : "The four-hour check-in window has closed."}</p>
                      <Button
                        disabled={!memberCheckInAvailable}
                        onClick={() => setCheckInOpen((open) => !open)}
                        type="button"
                        variant="secondary"
                      >
                        <UserCheck aria-hidden="true" size={16} />
                        {checkInOpen ? 'Hide member search' : 'Check in a member'}
                      </Button>
                      {checkInOpen ? (
                        <div className="event-checkins__search">
                          <label className="members-search">
                            <Search aria-hidden="true" size={17} />
                            <input
                              aria-label="Search members to check in"
                              onChange={(inputEvent) => setMemberSearchInput(inputEvent.target.value)}
                              placeholder="Search members"
                              value={memberSearchInput}
                            />
                          </label>
                          {checkInMembersQuery.error ? (
                            <ErrorState
                              title="Unable to find members"
                              message={errorMessage(checkInMembersQuery.error)}
                              action={<Button onClick={() => void checkInMembersQuery.refetch()} type="button" variant="secondary">Retry</Button>}
                            />
                          ) : checkInMembersQuery.isLoading ? (
                            <LoadingIndicator label="Searching members" />
                          ) : checkInMembersQuery.data?.members.length ? (
                            <ul className="event-member-list">
                              {checkInMembersQuery.data.members.map((member) => {
                                const isCheckedIn = checkedInIds.has(member.member_id)
                                return (
                                  <li key={member.member_id}>
                                    <div>
                                      <strong>{`${member.first_name} ${member.last_name}`.trim()}</strong>
                                      {member.email ? <span>{member.email}</span> : null}
                                    </div>
                                    <Button
                                      disabled={isCheckedIn || checkInMutation.isPending}
                                      onClick={() => void checkIn(member.member_id)}
                                      type="button"
                                      variant={isCheckedIn ? 'ghost' : 'secondary'}
                                    >
                                      {isCheckedIn
                                        ? 'Already checked in'
                                        : checkInMutation.isPending
                                          ? 'Checking in…'
                                          : 'Check in'}
                                    </Button>
                                  </li>
                                )
                              })}
                            </ul>
                          ) : (
                            <p className="gatherly-muted">No members matched this search.</p>
                          )}
                        </div>
                      ) : null}
                    </>
                  )}
                </section>
                <section aria-label="Guest registrations" className="event-checkins">
                  <div className="gatherly-section-heading">
                    <div>
                      <h3>Public guest registrations</h3>
                      <p>Guests who registered through the public event link. Check-in is recorded separately from member attendance.</p>
                    </div>
                    <UsersRound aria-hidden="true" size={20} />
                  </div>
                  {guestRegistrationsQuery.error ? (
                    <ErrorState
                      title="Unable to load guest registrations"
                      message={errorMessage(guestRegistrationsQuery.error)}
                      action={<Button onClick={() => void guestRegistrationsQuery.refetch()} type="button" variant="secondary">Retry guest registrations</Button>}
                    />
                  ) : guestRegistrationsQuery.isLoading ? (
                    <LoadingIndicator label="Loading guest registrations" />
                  ) : (
                    <>
                      <p className="gatherly-summary">
                        <strong>{guestRegistrationsQuery.data?.length ?? 0}</strong> registered guests
                        {' · '}
                        <strong>{(guestRegistrationsQuery.data ?? []).filter((registration) => registration.status === 'checked_in').length}</strong> checked in
                      </p>
                      {(guestRegistrationsQuery.data ?? []).length ? (
                        <ul className="event-member-list">
                          {(guestRegistrationsQuery.data ?? []).map((registration) => (
                            <li key={registration.registration_id}>
                              <div>
                                <strong>{registration.guest_name}</strong>
                                {registration.email ? <span>{registration.email}</span> : null}
                                {registration.phone ? <span>{registration.phone}</span> : null}
                              </div>
                              <div className="gatherly-page-actions">
                                <Badge tone={registration.status === 'checked_in' ? 'brand' : 'neutral'}>
                                  {registration.status === 'checked_in' ? 'Checked in' : registration.status.replace(/_/g, ' ')}
                                </Badge>
                                {registration.status === 'registered' ? (
                                  <Button
                                    disabled={!memberCheckInAvailable || guestCheckInMutation.isPending}
                                    onClick={() => void checkInGuest(registration.registration_id)}
                                    type="button"
                                    variant="secondary"
                                  >
                                    {guestCheckInMutation.isPending ? 'Checking in…' : 'Check in guest'}
                                  </Button>
                                ) : null}
                              </div>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <EmptyState title="No public guest registrations" description="No guests have registered through this event's public link." />
                      )}
                      {!memberCheckInAvailable ? (
                        <p className="gatherly-muted">
                          {checkInOpensAt !== null && Number.isFinite(checkInOpensAt)
                            ? 'Guest check-in opens at ' + new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(checkInOpensAt)) + ' and closes four hours later.'
                            : 'The event start time is invalid. Guest check-in is unavailable.'}
                        </p>
                      ) : (
                        <p className="gatherly-muted">Guest check-in is open. The API enforces the event check-in window.</p>
                      )}
                    </>
                  )}
                </section>
                </>
              ) : null}
            </>
          ) : null}
        </Modal>
      ) : null}

      <Modal className="modal--event-form" onClose={() => setCreateOpen(false)} open={createOpen} title="Create a new event">
        <EventForm
          disabled={createMutation.isPending}
          onCancel={() => setCreateOpen(false)}
          onSubmit={(values) => void submitCreate(values)}
        />
      </Modal>
      <Modal className="modal--event-form" onClose={() => setEditOpen(false)} open={editOpen && Boolean(event)} title="Edit event details">
        {event ? (
          <EventForm
            disabled={updateMutation.isPending}
            event={event}
            onCancel={() => setEditOpen(false)}
            onSubmit={(values) => void submitUpdate(values)}
          />
        ) : null}
      </Modal>
      <Modal
        onClose={() => setPendingCancellation(null)}
        open={Boolean(pendingCancellation)}
        title="Cancel event?"
      >
        <p className="gatherly-muted">This changes the event status to cancelled. It does not delete the event.</p>
        <div className="gatherly-form__actions">
          <Button onClick={() => setPendingCancellation(null)} type="button" variant="secondary">Keep event</Button>
          <Button
            disabled={updateMutation.isPending}
            onClick={() => {
              if (pendingCancellation) {
                void runUpdate(pendingCancellation.eventId, pendingCancellation.input)
              }
            }}
            type="button"
            variant="danger"
          >
            {updateMutation.isPending ? 'Cancelling…' : 'Confirm cancellation'}
          </Button>
        </div>
      </Modal>
    </div>
  )
}
