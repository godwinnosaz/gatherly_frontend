import { zodResolver } from '@hookform/resolvers/zod'
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Plus,
  RefreshCw,
  Search,
} from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { useForm } from 'react-hook-form'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { z } from 'zod'
import { ApiError } from '../../shared/api/api-error'
import { useTenantAuth } from '../../shared/auth/AuthProviders'
import { hasAnyTenantPermission } from '../../shared/auth/tenant-access'
import { Badge } from '../../shared/components/Badge'
import { Button } from '../../shared/components/Button'
import { EmptyState, ErrorState, LoadingIndicator } from '../../shared/components/Feedback'
import { Input, Select } from '../../shared/components/FormControls'
import { Modal } from '../../shared/components/Modal'
import { PageHeader } from '../../shared/components/PageHeader'
import { getMembers, membersQueryKey } from '../members/members-api'
import { dashboardQueryKey } from '../dashboard/dashboard-api'
import { eventsQueryKey, getEvent, getEvents, type EventRecord } from '../events/events-api'
import {
  attendanceQueryKey,
  createAttendanceSession,
  getAttendanceSession,
  getAttendanceSessions,
  markAttendance,
  type AttendanceMark,
  type AttendanceStatus,
  type AttendanceSession,
  type NewAttendanceSession,
} from './attendance-api'

const sessionPageSize = 25
const memberPageSize = 20
const attendanceStatuses: AttendanceStatus[] = ['present', 'absent', 'excused']

const sessionFormSchema = z.object({
  title: z.string().trim().min(1, 'Enter a session title.').max(255, 'Use 255 characters or fewer.'),
  session_date: z.string().min(1, 'Choose a session date.'),
  type: z.string().trim().min(1, 'Enter a session type.').max(100, 'Use 100 characters or fewer.'),
  event_id: z.string(),
})

type SessionFormValues = z.infer<typeof sessionFormSchema>

function errorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.statusCode === 401) return 'Your session has expired. Sign in again to continue.'
    if (error.statusCode === 403) return 'Attendance session access is restricted for this role.'
    return error.message
  }
  return error instanceof Error ? error.message : 'The request could not be completed.'
}

function formatSessionDate(value: string): string {
  const parsed = new Date(value.includes('T') ? value : `${value}T00:00:00`)
  return Number.isNaN(parsed.getTime())
    ? value
    : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(parsed)
}

function getLocalToday(): string {
  const today = new Date()
  return new Date(today.getTime() - today.getTimezoneOffset() * 60_000).toISOString().slice(0, 10)
}

function statusTone(status: AttendanceStatus): 'brand' | 'neutral' | 'warning' {
  if (status === 'present') return 'brand'
  if (status === 'excused') return 'warning'
  return 'neutral'
}

function SessionForm({
  events,
  initialEventId,
  initialTitle,
  disabled,
  onCancel,
  onSubmit,
}: {
  events: EventRecord[]
  initialEventId: string
  initialTitle: string
  disabled: boolean
  onCancel: () => void
  onSubmit: (values: SessionFormValues) => void
}) {
  const [localToday] = useState(getLocalToday)
  const {
    formState: { errors },
    handleSubmit,
    register,
  } = useForm<SessionFormValues>({
    resolver: zodResolver(sessionFormSchema),
    defaultValues: {
      title: initialTitle,
      session_date: localToday,
      type: 'Service',
      event_id: initialEventId,
    },
  })

  return (
    <form className="gatherly-form" noValidate onSubmit={handleSubmit(onSubmit)}>
      <div className="gatherly-form__grid">
        <Input
          autoComplete="off"
          error={errors.title?.message}
          id="attendance-title"
          label="Session title"
          maxLength={255}
          {...register('title')}
        />
        <Input
          error={errors.session_date?.message}
          id="attendance-date"
          label="Session date"
          type="date"
          {...register('session_date')}
        />
        <Input
          error={errors.type?.message}
          id="attendance-type"
          label="Session type"
          maxLength={100}
          {...register('type')}
        />
        <Select id="attendance-event" label="Link to event" {...register('event_id')}>
          <option value="">No linked event</option>
          {events.map((event) => (
            <option key={event.event_id} value={event.event_id}>
              {event.title} · {formatSessionDate(event.event_date)}
            </option>
          ))}
        </Select>
      </div>
      <p className="gatherly-muted">
        Branch and department assignment are not supported by the attendance session API.
      </p>
      <div className="gatherly-form__actions">
        <Button onClick={onCancel} type="button" variant="secondary">Cancel</Button>
        <Button disabled={disabled} type="submit">
          {disabled ? 'Creating…' : 'Create session'}
        </Button>
      </div>
    </form>
  )
}

function SessionSummary({ records }: { records: { status: AttendanceStatus }[] }) {
  const present = records.filter((record) => record.status === 'present').length
  const absent = records.filter((record) => record.status === 'absent').length
  const excused = records.filter((record) => record.status === 'excused').length
  return (
    <div aria-label="Attendance summary" className="attendance-summary">
      <div><span>Present</span><strong>{present}</strong></div>
      <div><span>Absent</span><strong>{absent}</strong></div>
      <div><span>Excused</span><strong>{excused}</strong></div>
      <div><span>Marked</span><strong>{records.length}</strong></div>
    </div>
  )
}

export function AttendancePage() {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const { sessionId = '' } = useParams()
  const [searchParams] = useSearchParams()
  const linkedEventId = searchParams.get('eventId') ?? ''
  const { user } = useTenantAuth()
  const canManageAttendance = hasAnyTenantPermission(user, 'attendance.view', 'attendance.create', 'attendance.mark')
  const [page, setPage] = useState(1)
  const [createOpen, setCreateOpen] = useState(Boolean(linkedEventId))
  const [memberSearchInput, setMemberSearchInput] = useState('')
  const [memberSearch, setMemberSearch] = useState('')
  const [statusOverrides, setStatusOverrides] = useState<
    Record<string, Record<string, AttendanceStatus>>
  >({})
  const [notice, setNotice] = useState('')
  const [actionError, setActionError] = useState('')

  useEffect(() => {
    const timer = window.setTimeout(() => setMemberSearch(memberSearchInput.trim()), 250)
    return () => window.clearTimeout(timer)
  }, [memberSearchInput])

  const sessionsQuery = useQuery({
    queryKey: [...attendanceQueryKey, { page, limit: sessionPageSize }],
    queryFn: () => getAttendanceSessions(page, sessionPageSize),
    enabled: canManageAttendance && !sessionId,
  })
  const sessionDetailsQuery = useQuery({
    queryKey: [...attendanceQueryKey, 'session', sessionId],
    queryFn: () => getAttendanceSession(sessionId),
    enabled: canManageAttendance && Boolean(sessionId),
  })
  const membersQuery = useQuery({
    queryKey: [...membersQueryKey, 'attendance-selection', memberSearch],
    queryFn: () => getMembers({
      page: 1,
      limit: memberPageSize,
      search: memberSearch,
      status: 'all',
      branchId: '',
    }),
    enabled: canManageAttendance && Boolean(sessionId),
  })
  const eventsQuery = useQuery({
    queryKey: [...eventsQueryKey, { page: 1, limit: 50 }],
    queryFn: () => getEvents(1, 50),
    enabled: canManageAttendance && createOpen,
  })
  const linkedEventQuery = useQuery({
    queryKey: [...eventsQueryKey, 'detail', linkedEventId],
    queryFn: () => getEvent(linkedEventId),
    enabled: canManageAttendance && createOpen && Boolean(linkedEventId),
  })

  const createMutation = useMutation({
    mutationFn: createAttendanceSession,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: attendanceQueryKey })
    },
  })
  const markMutation = useMutation({
    mutationFn: ({ id, records }: { id: string; records: AttendanceMark[] }) => markAttendance(id, records),
    onSuccess: async (_result, variables) => {
      setStatusOverrides((current) => ({ ...current, [variables.id]: {} }))
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: attendanceQueryKey }),
        queryClient.invalidateQueries({ queryKey: [...dashboardQueryKey, 'attendance'] }),
      ])
    },
  })

  const eventOptions = [
    ...(eventsQuery.data?.events ?? []),
    ...(linkedEventQuery.data &&
    !(eventsQuery.data?.events.some((event) => event.event_id === linkedEventId))
      ? [linkedEventQuery.data]
      : []),
  ]
  const sessionDetails = sessionDetailsQuery.data
  const currentStatusOverrides = statusOverrides[sessionId] ?? {}
  const sessionRecordByMember = new Map(
    (sessionDetails?.records ?? []).map((record) => [record.member_id, record]),
  )

  async function submitCreate(values: SessionFormValues) {
    setActionError('')
    setNotice('')
    const input: NewAttendanceSession = {
      title: values.title,
      session_date: values.session_date,
      type: values.type,
      ...(values.event_id ? { event_id: values.event_id } : {}),
    }
    try {
      const session = await createMutation.mutateAsync(input)
      setCreateOpen(false)
      setNotice('The attendance session was created.')
      navigate(`/app/attendance/${encodeURIComponent(session.session_id)}`)
    } catch (error) {
      setActionError(errorMessage(error))
    }
  }

  async function submitAttendance(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!sessionId || markMutation.isPending) return
    const records: AttendanceMark[] = (sessionDetails?.records ?? []).map((record) => ({
      member_id: record.member_id,
      status: currentStatusOverrides[record.member_id] ?? record.status,
    }))
    for (const [member_id, status] of Object.entries(currentStatusOverrides)) {
      if (!sessionRecordByMember.has(member_id)) records.push({ member_id, status })
    }
    setActionError('')
    setNotice('')
    try {
      await markMutation.mutateAsync({ id: sessionId, records })
      setNotice('Attendance was saved.')
    } catch (error) {
      setActionError(errorMessage(error))
    }
  }

  if (!canManageAttendance) {
    return (
      <div className="attendance-page">
        <PageHeader title="Attendance" description="Manage tenant-wide attendance sessions." />
        <ErrorState
          title="Attendance access restricted"
          message="The backend currently permits attendance-session access only to super administrators and pastors with tenant-wide access."
        />
      </div>
    )
  }

  return (
    <div className="attendance-page">
      <PageHeader
        title={sessionId ? 'Record attendance' : 'Attendance'}
        description={sessionId
          ? 'Review attendance for this session and record present, absent, or excused statuses.'
          : 'View and manage tenant-wide attendance sessions.'}
        action={
          sessionId ? (
            <Button onClick={() => navigate('/app/attendance')} type="button" variant="secondary">
              <ChevronLeft aria-hidden="true" size={16} />
              All sessions
            </Button>
          ) : (
            <div className="gatherly-page-actions">
              <Button
                disabled={sessionsQuery.isFetching}
                onClick={() => void sessionsQuery.refetch()}
                type="button"
                variant="secondary"
              >
                <RefreshCw aria-hidden="true" size={16} />
                Refresh
              </Button>
              <Button onClick={() => setCreateOpen(true)} type="button">
                <Plus aria-hidden="true" size={16} />
                Create session
              </Button>
            </div>
          )
        }
      />

      {notice ? <div className="gatherly-notice" role="status">{notice}</div> : null}
      {actionError ? <div className="gatherly-error" role="alert">{actionError}</div> : null}

      {sessionId ? (
        sessionDetailsQuery.error ? (
          <ErrorState
            title={sessionDetailsQuery.error instanceof ApiError && sessionDetailsQuery.error.statusCode === 403 ? 'Access restricted' : 'Unable to load attendance session'}
            message={errorMessage(sessionDetailsQuery.error)}
            action={<Button onClick={() => void sessionDetailsQuery.refetch()} type="button" variant="secondary">Retry</Button>}
          />
        ) : sessionDetailsQuery.isLoading || !sessionDetails ? (
          <LoadingIndicator label="Loading attendance session" />
        ) : (
          <section aria-label="Attendance session details" className="card card--padded attendance-session-detail">
            <div className="gatherly-section-heading">
              <div>
                <h2>{sessionDetails.session.title}</h2>
                <p>{sessionDetails.session.type} · {formatSessionDate(sessionDetails.session.session_date)}</p>
              </div>
              {sessionDetails.session.event_id ? (
                <Link
                  className="button button--secondary"
                  to={`/app/events/${encodeURIComponent(sessionDetails.session.event_id)}`}
                >
                  <CalendarDays aria-hidden="true" size={16} />
                  View linked event
                </Link>
              ) : null}
            </div>
            <SessionSummary records={sessionDetails.records} />

            <form className="attendance-mark-form" onSubmit={(event) => void submitAttendance(event)}>
              <div className="gatherly-section-heading">
                <div>
                  <h3>Member attendance</h3>
                  <p>Search the tenant member directory, then save only the statuses you select.</p>
                </div>
              </div>
              <label className="members-search">
                <Search aria-hidden="true" size={17} />
                <input
                  aria-label="Search members for attendance"
                  onChange={(event) => setMemberSearchInput(event.target.value)}
                  placeholder="Search members"
                  value={memberSearchInput}
                />
              </label>
              {membersQuery.error ? (
                <ErrorState
                  title="Unable to load members"
                  message={errorMessage(membersQuery.error)}
                  action={<Button onClick={() => void membersQuery.refetch()} type="button" variant="secondary">Retry</Button>}
                />
              ) : membersQuery.isLoading ? (
                <LoadingIndicator label="Loading members" />
              ) : membersQuery.data?.members.length ? (
                <>
                  <p className="gatherly-muted">
                    Showing up to {memberPageSize} members from the API. Search to find other members.
                  </p>
                  <ul className="attendance-member-list">
                    {membersQuery.data.members.map((member) => {
                      const savedRecord = sessionRecordByMember.get(member.member_id)
                      const selectedStatus = currentStatusOverrides[member.member_id] ?? savedRecord?.status ?? ''
                      return (
                        <li key={member.member_id}>
                          <div>
                            <strong>{`${member.first_name} ${member.last_name}`.trim()}</strong>
                            {member.email ? <span>{member.email}</span> : null}
                            {savedRecord ? <Badge tone={statusTone(savedRecord.status)}>{savedRecord.status}</Badge> : null}
                          </div>
                          <Select
                            aria-label={`Attendance status for ${`${member.first_name} ${member.last_name}`.trim()}`}
                            id={`attendance-status-${member.member_id}`}
                            label="Status"
                            onChange={(event) => {
                              const value = event.target.value
                              setStatusOverrides((current) => {
                                const nextOverrides = { ...(current[sessionId] ?? {}) }
                                const selectedStatus = attendanceStatuses.find((status) => status === value)
                                if (selectedStatus) nextOverrides[member.member_id] = selectedStatus
                                else if (savedRecord) nextOverrides[member.member_id] = savedRecord.status
                                else delete nextOverrides[member.member_id]
                                return { ...current, [sessionId]: nextOverrides }
                              })
                            }}
                            value={selectedStatus}
                          >
                            <option disabled={Boolean(savedRecord)} value="">Not marked</option>
                            {attendanceStatuses.map((status) => (
                              <option key={status} value={status}>{status}</option>
                            ))}
                          </Select>
                        </li>
                      )
                    })}
                  </ul>
                  <div className="gatherly-form__actions">
                    <Button disabled={markMutation.isPending} type="submit">
                      <ClipboardCheck aria-hidden="true" size={16} />
                      {markMutation.isPending ? 'Saving…' : 'Save attendance'}
                    </Button>
                  </div>
                </>
              ) : (
                <EmptyState
                  title="No members found"
                  description="The member API returned no records for this search."
                />
              )}
            </form>
          </section>
        )
      ) : (
        <section aria-label="Attendance sessions" className="card card--padded attendance-directory">
          <div className="gatherly-section-heading">
            <div>
              <h2>Attendance sessions</h2>
              <p>Sessions are tenant-wide and can optionally be linked to an event.</p>
            </div>
            <ClipboardCheck aria-hidden="true" size={20} />
          </div>
          {sessionsQuery.error ? (
            <ErrorState
              title={sessionsQuery.error instanceof ApiError && sessionsQuery.error.statusCode === 403 ? 'Access restricted' : 'Unable to load attendance sessions'}
              message={errorMessage(sessionsQuery.error)}
              action={<Button onClick={() => void sessionsQuery.refetch()} type="button" variant="secondary">Retry</Button>}
            />
          ) : sessionsQuery.isLoading ? (
            <LoadingIndicator label="Loading attendance sessions" />
          ) : sessionsQuery.data?.sessions.length ? (
            <>
              <ul className="attendance-session-list">
                {sessionsQuery.data.sessions.map((session: AttendanceSession) => (
                  <li key={session.session_id}>
                    <div className="attendance-session-list__main">
                      <h3>{session.title}</h3>
                      <p>{session.type} · {formatSessionDate(session.session_date)}</p>
                      {session.event_id ? (
                        <Link to={`/app/events/${encodeURIComponent(session.event_id)}`}>
                          Open linked event
                        </Link>
                      ) : (
                        <span className="gatherly-muted">Not linked to an event</span>
                      )}
                    </div>
                    <Button
                      onClick={() => navigate(`/app/attendance/${encodeURIComponent(session.session_id)}`)}
                      type="button"
                      variant="secondary"
                    >
                      Record attendance
                    </Button>
                  </li>
                ))}
              </ul>
              <div aria-label="Attendance pagination" className="gatherly-pagination">
                <span>
                  Showing page {sessionsQuery.data.pagination.page} of {sessionsQuery.data.pagination.pages}
                  {' '}({sessionsQuery.data.pagination.total} sessions)
                </span>
                <div>
                  <Button
                    disabled={page <= 1 || sessionsQuery.isFetching}
                    onClick={() => setPage((current) => Math.max(1, current - 1))}
                    type="button"
                    variant="secondary"
                  >
                    <ChevronLeft aria-hidden="true" size={16} /> Previous
                  </Button>
                  <Button
                    disabled={page >= sessionsQuery.data.pagination.pages || sessionsQuery.isFetching}
                    onClick={() => setPage((current) => current + 1)}
                    type="button"
                    variant="secondary"
                  >
                    Next <ChevronRight aria-hidden="true" size={16} />
                  </Button>
                </div>
              </div>
            </>
          ) : sessionsQuery.data ? (
            <EmptyState
              title="No attendance sessions"
              description="Create a session to record attendance for eligible members."
              action={<Button onClick={() => setCreateOpen(true)} type="button">Create session</Button>}
            />
          ) : null}
        </section>
      )}

      <Modal onClose={() => setCreateOpen(false)} open={createOpen && !sessionId} title="Create attendance session">
        {eventsQuery.isLoading && !linkedEventQuery.data ? (
          <LoadingIndicator label="Loading events" />
        ) : (
          <>
            {eventsQuery.error ? (
              <div className="gatherly-error" role="alert">
                Event choices could not be loaded. You can still create a session without linking an event.
                <Button onClick={() => void eventsQuery.refetch()} type="button" variant="secondary">Retry event list</Button>
              </div>
            ) : null}
            {linkedEventQuery.error ? (
              <div className="gatherly-error" role="alert">
                The linked event could not be loaded. Choose an available event or continue without a link.
                <Button onClick={() => void linkedEventQuery.refetch()} type="button" variant="secondary">Retry linked event</Button>
              </div>
            ) : null}
            <SessionForm
              disabled={createMutation.isPending}
              events={eventOptions}
              initialEventId={linkedEventQuery.data?.event_id ?? ''}
              initialTitle={linkedEventQuery.data?.title ?? ''}
              onCancel={() => setCreateOpen(false)}
              onSubmit={(values) => void submitCreate(values)}
            />
          </>
        )}
      </Modal>
    </div>
  )
}
