import {
  Activity,
  BarChart3,
  Building2,
  CalendarDays,
  Clock3,
  Coins,
  RefreshCw,
  UsersRound,
} from 'lucide-react'
import { useState, type FormEvent, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { ApiError } from '../../shared/api/api-error'
import { Badge } from '../../shared/components/Badge'
import { Button } from '../../shared/components/Button'
import { EmptyState, ErrorState, LoadingIndicator } from '../../shared/components/Feedback'
import { PageHeader } from '../../shared/components/PageHeader'
import { dashboardQueryKey } from './dashboard-api'
import { membersQueryKey } from '../members/members-api'
import { structureQueryKey } from '../organization-structure/organization-structure-api'
import type { DashboardEvent, FinanceSummary, NewEventInput } from './dashboard-api'
import { useOrganizationDashboard } from './use-organization-dashboard'

function getLocalDateInputValue(date: Date): string {
  const localDate = new Date(date)
  localDate.setMinutes(localDate.getMinutes() - localDate.getTimezoneOffset())
  return localDate.toISOString().slice(0, 10)
}

function getInitialDashboardDates() {
  const now = new Date()
  const start = new Date(now)
  start.setFullYear(start.getFullYear() - 1)
  return {
    today: getLocalDateInputValue(now),
    startDate: getLocalDateInputValue(start),
    currentDate: new Intl.DateTimeFormat(undefined, { dateStyle: 'full' }).format(now),
  }
}

function objectRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}
function dashboardTemplateName(key: string): string {
  const names: Record<string, string> = {
    general: 'General workspace',
    admin: 'Administration dashboard',
    pastoral: 'Pastoral dashboard',
    leadership: 'Leadership dashboard',
    administration: 'Administration dashboard',
    finance: 'Finance dashboard',
    department: 'Department dashboard',
    member: 'Member dashboard',
    network: 'Network dashboard',
  }
  return names[key] ?? 'General workspace'
}

function organizationInitials(name: string): string {
  const ignoredWords = new Set(['a', 'an', 'and', 'of', 'the', 'for', 'in', 'on'])
  const words = name.trim().split(/\s+/).filter((word) => word && !ignoredWords.has(word.toLowerCase()))
  const initials = words.map((word) => Array.from(word)[0]).join('').toUpperCase()
  return initials || Array.from(name.trim())[0]?.toUpperCase() || 'G'
}

function apiErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.statusCode === 403) return 'Your account is not authorized to view this information.'
    if (error.statusCode === 401) return 'Your session has expired. Sign in again to continue.'
    return error.message
  }
  return error instanceof Error ? error.message : 'We could not complete this request.'
}

function metricValue(value: number): string {
  return new Intl.NumberFormat().format(value)
}

function financialAmount(value: number | string): string {
  return typeof value === 'string' ? value : metricValue(value)
}

function formatMonth(month: string): string {
  const parsed = new Date(`${month}-01T00:00:00Z`)
  return Number.isNaN(parsed.getTime())
    ? month
    : new Intl.DateTimeFormat(undefined, { month: 'short', year: '2-digit', timeZone: 'UTC' }).format(parsed)
}

function formatEventDate(value: string): string {
  const parsed = new Date(value.includes('T') ? value : `${value.slice(0, 10)}T00:00:00`)
  return Number.isNaN(parsed.getTime())
    ? value
    : new Intl.DateTimeFormat(undefined, {
        dateStyle: 'medium',
        ...(value.includes('T') ? { timeStyle: 'short' as const } : {}),
      }).format(parsed)
}

function MetricCard({
  title,
  description,
  value,
  loading,
  error,
  unavailable,
  onRetry,
  icon,
}: {
  title: string
  description: string
  value?: FinanceSummary['balance']
  loading?: boolean
  error?: unknown
  unavailable?: string
  onRetry?: () => void
  icon: ReactNode
}) {
  return (
    <article className="dashboard-metric">
      <div className="dashboard-metric__top">
        <span className="dashboard-metric__icon">{icon}</span>
        <span className="dashboard-metric__label">{title}</span>
      </div>
      {error ? (
        <div className="dashboard-metric__unavailable" role="alert">
          <strong>Unavailable</strong>
          <span>{apiErrorMessage(error)}</span>
          {onRetry ? <Button onClick={onRetry} size="small" type="button" variant="ghost">Retry</Button> : null}
        </div>
      ) : loading ? (
        <LoadingIndicator label={`Loading ${title.toLowerCase()}`} />
      ) : typeof value === 'number' || typeof value === 'string' ? (
        <strong className="dashboard-metric__value">
          {typeof value === 'number' ? metricValue(value) : value}
        </strong>
      ) : (
        <div className="dashboard-metric__unavailable">
          <strong>Unavailable</strong>
          <span>{unavailable ?? 'No information is available yet.'}</span>
        </div>
      )}
      <p>{description}</p>
    </article>
  )
}

function PanelError({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  return (
    <ErrorState
      title={error instanceof ApiError && error.statusCode === 403 ? 'Access restricted' : 'Unable to load dashboard data'}
      message={apiErrorMessage(error)}
      action={<Button onClick={onRetry} type="button" variant="secondary">Retry</Button>}
    />
  )
}

function BarList({
  items,
  label,
}: {
  items: { label: string; value: number }[]
  label: string
}) {
  const max = Math.max(0, ...items.map((item) => item.value))
  return (
    <ul aria-label={label} className="dashboard-bar-list">
      {items.map((item) => (
        <li key={item.label}>
          <div className="dashboard-bar-list__heading">
            <span>{item.label}</span>
            <strong>{metricValue(item.value)}</strong>
          </div>
          <div aria-hidden="true" className="dashboard-bar-list__track">
            <span style={{ width: max > 0 ? `${(item.value / max) * 100}%` : '0%' }} />
          </div>
        </li>
      ))}
    </ul>
  )
}

function MembershipChart({ points }: { points: { month: string; new_members: number }[] }) {
  if (points.length === 0) {
    return (
      <EmptyState
        title="No membership trend data"
        description="There are no new-member records for this date range."
      />
    )
  }
  const max = Math.max(...points.map((point) => point.new_members))
  return (
    <div aria-label="New members by month" className="dashboard-chart" role="img">
      {points.map((point) => (
        <div
          aria-label={`${formatMonth(point.month)}: ${metricValue(point.new_members)} new members`}
          className="dashboard-chart__column"
          key={point.month}
        >
          <strong>{metricValue(point.new_members)}</strong>
          <span
            className="dashboard-chart__bar"
            style={{ height: max > 0 ? `${(point.new_members / max) * 100}%` : '0%' }}
          />
          <span className="dashboard-chart__label">{formatMonth(point.month)}</span>
        </div>
      ))}
    </div>
  )
}

function CreateEventForm({
  disabled,
  onCancel,
  onSubmit,
}: {
  disabled: boolean
  onCancel: () => void
  onSubmit: (input: NewEventInput) => void
}) {
  const [values, setValues] = useState<NewEventInput>({
    title: '',
    event_date: '',
    type: 'Service',
    location: '',
    description: '',
  })
  const [formError, setFormError] = useState('')

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (disabled) return
    if (!values.title.trim()) {
      setFormError('Enter an event title.')
      return
    }
    setFormError('')
    onSubmit({ ...values, title: values.title.trim() })
  }

  return (
    <form className="card card--padded dashboard-event-form" onSubmit={submit}>
      <div className="dashboard-panel__heading">
        <div>
          <h3>Schedule an event</h3>
          <p>This event will be visible across your organization.</p>
        </div>
        <Button onClick={onCancel} type="button" variant="ghost">Cancel</Button>
      </div>
      <div className="dashboard-event-form__grid">
        <label>
          <span>Event title</span>
          <input
            autoComplete="off"
            className="form-control__input"
            maxLength={255}
            onChange={(event) => setValues((current) => ({ ...current, title: event.target.value }))}
            required
            value={values.title}
          />
        </label>
        <label>
          <span>Date and time</span>
          <input
            className="form-control__input"
            onChange={(event) => setValues((current) => ({ ...current, event_date: event.target.value }))}
            required
            type="datetime-local"
            value={values.event_date}
          />
        </label>
        <label>
          <span>Event type</span>
          <input
            className="form-control__input"
            maxLength={100}
            onChange={(event) => setValues((current) => ({ ...current, type: event.target.value }))}
            value={values.type}
          />
        </label>
        <label>
          <span>Location</span>
          <input
            className="form-control__input"
            maxLength={255}
            onChange={(event) => setValues((current) => ({ ...current, location: event.target.value }))}
            value={values.location}
          />
        </label>
        <label className="dashboard-event-form__description">
          <span>Description</span>
          <textarea
            className="form-control__input"
            onChange={(event) => setValues((current) => ({ ...current, description: event.target.value }))}
            rows={3}
            value={values.description}
          />
        </label>
      </div>
      {formError ? <p className="dashboard-inline-error" role="alert">{formError}</p> : null}
      <div className="dashboard-event-form__actions">
        <Button disabled={disabled} type="submit">{disabled ? 'Scheduling…' : 'Schedule event'}</Button>
      </div>
    </form>
  )
}

export function DashboardPage() {
  const queryClient = useQueryClient()
  const [initialDates] = useState(getInitialDashboardDates)
  const [selectedBranchId, setSelectedBranchId] = useState('')
  const [selectedEventId, setSelectedEventId] = useState('')
  const [startDate, setStartDate] = useState(initialDates.startDate)
  const [endDate, setEndDate] = useState(initialDates.today)
  const [createEventOpen, setCreateEventOpen] = useState(false)
  const [actionError, setActionError] = useState('')
  const [notice, setNotice] = useState('')
  const dashboard = useOrganizationDashboard({
    selectedBranchId,
    selectedEventId,
    startDate,
    endDate,
  })
  const { user } = dashboard
  const branches = dashboard.branchesQuery.data ?? []
  const departments = dashboard.departmentsQuery.data ?? []
  const organization = objectRecord(user?.organization) ?? objectRecord(user?.tenant)
  const organizationName = text(organization?.name) || text(user?.organization_name) || text(user?.tenant_name)
  const organizationMark = organizationInitials(organizationName || text(user?.organization_name) || text(user?.tenant_name) || 'Gatherly')
  const branchName = branches.find((branch) => branch.branch_id === dashboard.branchContextId)?.name
  const hasValidDateRange = Boolean(startDate && endDate && startDate <= endDate)
  const memberContextUnavailable =
    !dashboard.isOrganizationWide && !dashboard.branchContextId && !dashboard.branchesQuery.isLoading

  async function refreshDashboard() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: [...dashboardQueryKey] }),
      queryClient.invalidateQueries({ queryKey: [...membersQueryKey] }),
      queryClient.invalidateQueries({ queryKey: [...structureQueryKey] }),
    ])
  }

  async function submitEvent(input: NewEventInput) {
    setActionError('')
    setNotice('')
    try {
      await dashboard.eventMutation.mutateAsync(input)
      setCreateEventOpen(false)
      setNotice('The event was scheduled successfully.')
    } catch (error) {
      setActionError(apiErrorMessage(error))
    }
  }

  const totalMembersUnavailable = memberContextUnavailable
    ? dashboard.branchesQuery.error ?? new Error('No authorized branch context is available.')
    : dashboard.totalMembersQuery.error
  const activeMembersUnavailable = memberContextUnavailable
    ? dashboard.branchesQuery.error ?? new Error('No authorized branch context is available.')
    : dashboard.activeMembersQuery.error
  const financeUnavailable =
    !dashboard.isOrganizationWide && !dashboard.branchContextId && !dashboard.branchesQuery.isLoading
      ? dashboard.branchesQuery.error ?? new Error('No authorized branch context is available.')
      : dashboard.financeQuery.error
  const organizationScopeDescription = dashboard.canLoadOrganizationReports
    ? 'Organization-wide view'
    : branchName
      ? `Branch view: ${branchName}`
      : !dashboard.isOrganizationWide && dashboard.branchesQuery.isSuccess
        ? 'No accessible branch is assigned'
        : 'Branch scope is being resolved'

  return (
    <div className="dashboard-page">
      <PageHeader
        title={`${dashboardTemplateName(dashboard.dashboardKey)} · ${organizationMark}`}
        description={
          `${dashboardTemplateName(dashboard.dashboardKey)} · ${organizationName || 'Your organization'} · ${initialDates.currentDate}`
        }
        action={
          <Button
            disabled={
              dashboard.branchesQuery.isFetching ||
              dashboard.departmentsQuery.isFetching ||
              dashboard.totalMembersQuery.isFetching
            }
            onClick={() => void refreshDashboard()}
            type="button"
            variant="secondary"
          >
            <RefreshCw aria-hidden="true" size={16} />
            Refresh
          </Button>
        }
      />

      {notice ? <div className="dashboard-notice" role="status">{notice}</div> : null}
      {actionError ? <div className="dashboard-action-error" role="alert">{actionError}</div> : null}

      <section aria-label="Dashboard filters" className="card dashboard-toolbar">
        <div className="dashboard-toolbar__scope">
          <span className="dashboard-toolbar__eyebrow">Data scope</span>
          <strong>{organizationScopeDescription}</strong>
        </div>
        <label className="dashboard-filter">
          <span>Branch</span>
          <select
            aria-label="Dashboard branch"
            disabled={
              dashboard.branchesQuery.isLoading ||
              Boolean(dashboard.branchesQuery.error) ||
              branches.length === 0
            }
            onChange={(event) => {
              setSelectedBranchId(event.target.value)
              setSelectedEventId('')
              setCreateEventOpen(false)
            }}
            value={dashboard.branchContextId}
          >
            {dashboard.isOrganizationWide ? <option value="">All accessible branches</option> : null}
            {branches.map((branch) => (
              <option key={branch.branch_id} value={branch.branch_id}>{branch.name}</option>
            ))}
          </select>
        </label>
        {dashboard.branchesQuery.error ? (
          <span className="dashboard-toolbar__error">{apiErrorMessage(dashboard.branchesQuery.error)}</span>
        ) : null}
      </section>

      <section aria-label="Organization statistics" className="dashboard-metrics">
        {dashboard.canViewMembers ? (
          <>
        <MetricCard
          description={dashboard.branchContextId ? 'In the selected branch' : 'Across the organization'}
          error={totalMembersUnavailable}
          icon={<UsersRound aria-hidden="true" size={18} />}
          loading={
            !memberContextUnavailable &&
            (dashboard.totalMembersQuery.isLoading || dashboard.branchesQuery.isLoading)
          }
          onRetry={() => {
            if (memberContextUnavailable) void dashboard.branchesQuery.refetch()
            else void dashboard.totalMembersQuery.refetch()
          }}
          title="Total members"
          unavailable={
            memberContextUnavailable
              ? 'An accessible branch is required to load member totals.'
              : undefined
          }
          value={dashboard.totalMembersQuery.data?.pagination.total}
        />
        <MetricCard
          description="Current membership status"
          error={activeMembersUnavailable}
          icon={<Activity aria-hidden="true" size={18} />}
          loading={
            !memberContextUnavailable &&
            (dashboard.activeMembersQuery.isLoading || dashboard.branchesQuery.isLoading)
          }
          onRetry={() => {
            if (memberContextUnavailable) void dashboard.branchesQuery.refetch()
            else void dashboard.activeMembersQuery.refetch()
          }}
          title="Active members"
          unavailable={
            memberContextUnavailable
              ? 'An accessible branch is required to load member totals.'
              : undefined
          }
          value={dashboard.activeMembersQuery.data?.pagination.total}
        />
          </>
        ) : null}
        {dashboard.canViewBranches ? (
        <MetricCard
          description="Branches visible to this account"
          error={dashboard.branchesQuery.error}
          icon={<Building2 aria-hidden="true" size={18} />}
          loading={dashboard.branchesQuery.isLoading}
          onRetry={() => void dashboard.branchesQuery.refetch()}
          title="Accessible branches"
          value={dashboard.branchesQuery.data?.length}
        />
        ) : null}
        {dashboard.canViewDepartments ? (
        <MetricCard
          description="Departments in your organization"
          error={dashboard.departmentsQuery.error}
          icon={<UsersRound aria-hidden="true" size={18} />}
          loading={dashboard.departmentsQuery.isLoading}
          onRetry={() => void dashboard.departmentsQuery.refetch()}
          title="Departments"
          value={dashboard.departmentsQuery.data?.length}
        />
        ) : null}
        {dashboard.showEvents ? (
          <MetricCard
            description="Events scheduled for today or later"
            error={dashboard.eventsReportQuery.error}
            icon={<CalendarDays aria-hidden="true" size={18} />}
            loading={dashboard.eventsReportQuery.isLoading}
            onRetry={() => void dashboard.eventsReportQuery.refetch()}
            title="Future-dated events"
            value={dashboard.eventsReportQuery.data?.upcoming_events_count}
          />
        ) : null}
        {dashboard.showFinance ? (
          <MetricCard
            description="Recorded income minus expenditure"
            error={financeUnavailable}
            icon={<Coins aria-hidden="true" size={18} />}
            loading={!financeUnavailable && dashboard.financeQuery.isLoading}
            onRetry={() => void dashboard.financeQuery.refetch()}
            title="Recorded balance"
            value={financeUnavailable ? undefined : dashboard.financeQuery.data?.balance}
          />
        ) : null}
      </section>

      {dashboard.canViewMembers || dashboard.canCreateMembers || dashboard.canManageBranches || dashboard.canManageDepartments || dashboard.canCreateEvent ? (
      <section aria-label="Quick actions" className="card card--padded dashboard-quick-actions">
        <div className="dashboard-panel__heading">
          <div>
            <h2>Quick actions</h2>
            <p>Common tasks you can complete quickly.</p>
          </div>
        </div>
        <div className="dashboard-quick-actions__links">
          {dashboard.canViewMembers || dashboard.canCreateMembers ? (
            <Link className="button button--secondary" to="/app/members">
              <UsersRound aria-hidden="true" size={16} />
              Manage members
            </Link>
          ) : null}
          {dashboard.canManageBranches ? (
            <Link className="button button--secondary" to="/app/structure/branches">
              <Building2 aria-hidden="true" size={16} />
              Manage branches
            </Link>
          ) : null}
          {dashboard.canManageDepartments ? (
            <Link className="button button--secondary" to="/app/structure/departments">
              <UsersRound aria-hidden="true" size={16} />
              Manage departments
            </Link>
          ) : null}
          {dashboard.canCreateEvent ? (
            <Button className="dashboard-quick-action" onClick={() => setCreateEventOpen(true)} type="button" variant="secondary">
              <CalendarDays aria-hidden="true" size={16} />
              Create event
            </Button>
          ) : null}
        </div>
      </section>
      ) : null}

      {createEventOpen ? (
        <CreateEventForm
          disabled={dashboard.eventMutation.isPending}
          onCancel={() => setCreateEventOpen(false)}
          onSubmit={(input) => void submitEvent(input)}
        />
      ) : null}

      <div className="dashboard-grid">
        {dashboard.showMembershipAnalytics ? (
        <section aria-label="Membership analytics" className="card card--padded dashboard-panel">
          <div className="dashboard-panel__heading">
            <div>
              <h2>Membership analytics</h2>
              <p>Track new members over time. Membership totals and status counts show the current organization figures.</p>
            </div>
            <BarChart3 aria-hidden="true" size={20} />
          </div>
          <div className="dashboard-date-range">
            <label>
              <span>From</span>
              <input
                aria-label="Membership trend start date"
                aria-invalid={!hasValidDateRange}
                aria-describedby={!hasValidDateRange ? 'dashboard-date-range-error' : undefined}
                disabled={!dashboard.canLoadOrganizationReports}
                max={endDate || undefined}
                onChange={(event) => setStartDate(event.target.value)}
                type="date"
                value={startDate}
              />
            </label>
            <label>
              <span>To</span>
              <input
                aria-label="Membership trend end date"
                aria-invalid={!hasValidDateRange}
                aria-describedby={!hasValidDateRange ? 'dashboard-date-range-error' : undefined}
                disabled={!dashboard.canLoadOrganizationReports}
                min={startDate || undefined}
                onChange={(event) => setEndDate(event.target.value)}
                type="date"
                value={endDate}
              />
            </label>
          </div>
          {!hasValidDateRange ? (
            <p className="dashboard-inline-error" id="dashboard-date-range-error" role="alert">Choose a valid date range. The start date must be on or before the end date.</p>
          ) : !dashboard.canLoadOrganizationReports ? (
            <p className="dashboard-unavailable">
              Membership trends are available for the whole organization. Select “All accessible branches” to view them.
            </p>
          ) : dashboard.membershipReportQuery.error ? (
            <PanelError
              error={dashboard.membershipReportQuery.error}
              onRetry={() => void dashboard.membershipReportQuery.refetch()}
            />
          ) : dashboard.membershipReportQuery.isLoading ? (
            <LoadingIndicator label="Loading membership analytics" />
          ) : dashboard.membershipReportQuery.data ? (
            <>
              <div className="dashboard-report-stats">
                <div><span>Total membership</span><strong>{metricValue(dashboard.membershipReportQuery.data.total_members)}</strong></div>
                <div><span>Active</span><strong>{metricValue(dashboard.membershipReportQuery.data.active_members)}</strong></div>
                <div><span>Inactive</span><strong>{metricValue(dashboard.membershipReportQuery.data.inactive_members)}</strong></div>
                <div><span>New in range</span><strong>{metricValue(dashboard.membershipReportQuery.data.new_in_range)}</strong></div>
              </div>
              <h3 className="dashboard-subheading">New members by month</h3>
              <MembershipChart points={dashboard.membershipReportQuery.data.join_trend} />
              <h3 className="dashboard-subheading">Membership status</h3>
              {dashboard.membershipReportQuery.data.status_distribution.length ? (
                <BarList
                  items={dashboard.membershipReportQuery.data.status_distribution.map((item) => ({
                    label: item.status,
                    value: item.count,
                  }))}
                  label="Member count by status"
                />
              ) : (
                <p className="dashboard-unavailable">No membership status breakdown is available yet.</p>
              )}
            </>
          ) : (
            <p className="dashboard-unavailable">Membership analytics are unavailable.</p>
          )}
        </section>
        ) : null}

        {dashboard.showStructureOverview ? (
        <section aria-label="Branch and department overview" className="card card--padded dashboard-panel">
          <div className="dashboard-panel__heading">
            <div>
              <h2>Branch and department overview</h2>
              <p>View branch and department information available to your account.</p>
            </div>
            <Building2 aria-hidden="true" size={20} />
          </div>
          {dashboard.canSeeBranchOverview ? (
            dashboard.branchOverviewQuery.error ? (
              <PanelError
                error={dashboard.branchOverviewQuery.error}
                onRetry={() => void dashboard.branchOverviewQuery.refetch()}
              />
            ) : dashboard.branchOverviewQuery.isLoading ? (
              <LoadingIndicator label="Loading branch overview" />
            ) : dashboard.branchOverviewQuery.data ? (
              <>
                <h3 className="dashboard-subheading">Members by branch</h3>
                {(() => {
                  const overviewBranches = dashboard.branchContextId
                    ? dashboard.branchOverviewQuery.data.branches.filter(
                        (branch) => branch.branch_id === dashboard.branchContextId,
                      )
                    : dashboard.branchOverviewQuery.data.branches
                  return overviewBranches.length ? (
                    <BarList
                      items={overviewBranches.map((branch) => ({
                        label: branch.name,
                        value: branch.member_count,
                      }))}
                      label="Member count by branch"
                    />
                  ) : (
                    <p className="dashboard-unavailable">No branch summary is available for this selection.</p>
                  )
                })()}
                {!dashboard.branchContextId ? (
                  <>
                    <h3 className="dashboard-subheading">Branches by region</h3>
                    {dashboard.branchOverviewQuery.data.regional_breakdown.length ? (
                      <BarList
                        items={dashboard.branchOverviewQuery.data.regional_breakdown.map((region) => ({
                          label: region.name,
                          value: region.branch_count,
                        }))}
                        label="Branch count by region"
                      />
                    ) : (
                      <p className="dashboard-unavailable">No regional breakdown is available yet.</p>
                    )}
                  </>
                ) : null}
              </>
            ) : (
              <p className="dashboard-unavailable">Branch summaries are unavailable.</p>
            )
          ) : (
            <p className="dashboard-unavailable">
              Detailed branch membership summaries are available to organization administrators.
            </p>
          )}
          {dashboard.canLoadOrganizationReports && dashboard.membershipReportQuery.data ? (
            <>
              <h3 className="dashboard-subheading">Department membership</h3>
              {dashboard.membershipReportQuery.data.top_departments.length ? (
                <BarList
                  items={dashboard.membershipReportQuery.data.top_departments.map((department) => ({
                    label: department.department_name,
                    value: department.member_count,
                  }))}
                  label="Member assignments by top department"
                />
              ) : (
                <p className="dashboard-unavailable">No department membership breakdown is available yet.</p>
              )}
            </>
          ) : null}
          {dashboard.departmentsQuery.error ? (
            <p className="dashboard-inline-error" role="alert">
              Department list unavailable: {apiErrorMessage(dashboard.departmentsQuery.error)}
            </p>
          ) : (
            <p className="dashboard-muted">
              {metricValue(departments.length)} departments are listed in your organization; member summaries appear when reporting data is available.
            </p>
          )}
        </section>
        ) : null}
      </div>

      {dashboard.showEvents ? (
        <section aria-label="Upcoming events" className="card card--padded dashboard-panel dashboard-events">
          <div className="dashboard-panel__heading">
            <div>
              <h2>Upcoming events</h2>
              <p>Events scheduled for today or later appear here, including events with different statuses.</p>
            </div>
            <CalendarDays aria-hidden="true" size={20} />
          </div>
          {dashboard.eventsReportQuery.error ? (
            <PanelError
              error={dashboard.eventsReportQuery.error}
              onRetry={() => void dashboard.eventsReportQuery.refetch()}
            />
          ) : dashboard.eventsReportQuery.isLoading ? (
            <LoadingIndicator label="Loading upcoming events" />
          ) : dashboard.eventsReportQuery.data?.upcoming_events.length ? (
            <div className="dashboard-event-list">
              {dashboard.eventsReportQuery.data.upcoming_events.map((event) => (
                <article className="dashboard-event" key={event.event_id}>
                  <div className="dashboard-event__date">
                    <CalendarDays aria-hidden="true" size={16} />
                    <time dateTime={event.event_date}>{formatEventDate(event.event_date)}</time>
                  </div>
                  <div className="dashboard-event__main">
                    <h3>{event.title}</h3>
                    <p>{event.location || 'Location not added'}</p>
                  </div>
                  {event.status ? (
                    <Badge tone={event.status === 'cancelled' ? 'danger' : 'neutral'}>
                      {event.status}
                    </Badge>
                  ) : null}
                  <Button
                    onClick={() => setSelectedEventId(event.event_id)}
                    type="button"
                    variant="secondary"
                  >
                    View details
                  </Button>
                </article>
              ))}
            </div>
          ) : dashboard.eventsReportQuery.data ? (
            <EmptyState
              title="No upcoming events"
              description="There are no upcoming events for your organization."
              action={
                dashboard.canCreateEvent ? (
                  <Button className="dashboard-quick-action" onClick={() => setCreateEventOpen(true)} type="button" variant="secondary">Schedule an event</Button>
                ) : undefined
              }
            />
          ) : (
            <p className="dashboard-unavailable">Upcoming events are unavailable.</p>
          )}
          {selectedEventId ? (
            <div aria-label="Event details" className="dashboard-event-details">
              <div className="dashboard-panel__heading">
                <div><h3>Event details</h3></div>
                <Button onClick={() => setSelectedEventId('')} size="small" type="button" variant="ghost">
                  Close
                </Button>
              </div>
              {dashboard.eventDetailsQuery.error ? (
                <PanelError
                  error={dashboard.eventDetailsQuery.error}
                  onRetry={() => void dashboard.eventDetailsQuery.refetch()}
                />
              ) : dashboard.eventDetailsQuery.isLoading ? (
                <LoadingIndicator label="Loading event details" />
              ) : dashboard.eventDetailsQuery.data ? (
                <EventDetails event={dashboard.eventDetailsQuery.data} />
              ) : null}
            </div>
          ) : null}
        </section>
      ) : null}

      {dashboard.showAttendance ? (
        <section aria-label="Attendance overview" className="card card--padded dashboard-panel">
          <div className="dashboard-panel__heading">
            <div>
              <h2>Attendance overview</h2>
              <p>These are organization-wide attendance totals and are not affected by the branch or date filters above.</p>
            </div>
            <Clock3 aria-hidden="true" size={20} />
          </div>
          {dashboard.attendanceQuery.error ? (
            <PanelError
              error={dashboard.attendanceQuery.error}
              onRetry={() => void dashboard.attendanceQuery.refetch()}
            />
          ) : dashboard.attendanceQuery.isLoading ? (
            <LoadingIndicator label="Loading attendance summary" />
          ) : dashboard.attendanceQuery.data ? (
            <div className="dashboard-report-stats">
              <div><span>Attendance rate</span><strong>{dashboard.attendanceQuery.data.attendance_rate}%</strong></div>
              <div><span>Present</span><strong>{metricValue(dashboard.attendanceQuery.data.present)}</strong></div>
              <div><span>Absent</span><strong>{metricValue(dashboard.attendanceQuery.data.absent)}</strong></div>
              <div><span>Excused</span><strong>{metricValue(dashboard.attendanceQuery.data.excused)}</strong></div>
              <div><span>Total records</span><strong>{metricValue(dashboard.attendanceQuery.data.total)}</strong></div>
            </div>
          ) : (
            <p className="dashboard-unavailable">Attendance summary is unavailable.</p>
          )}
        </section>
      ) : null}

      {dashboard.showFinance ? (
        <section aria-label="Financial overview" className="card card--padded dashboard-panel">
          <div className="dashboard-panel__heading">
            <div>
              <h2>Financial overview</h2>
              <p>These totals include all recorded income and expenditure.</p>
            </div>
            <Coins aria-hidden="true" size={20} />
          </div>
          {dashboard.financeQuery.error ? (
            <PanelError
              error={dashboard.financeQuery.error}
              onRetry={() => void dashboard.financeQuery.refetch()}
            />
          ) : dashboard.financeQuery.isLoading ? (
            <LoadingIndicator label="Loading financial summary" />
          ) : dashboard.financeQuery.data ? (
            <div className="dashboard-report-stats">
              <div><span>Recorded income</span><strong>{financialAmount(dashboard.financeQuery.data.total_income)}</strong></div>
              <div><span>Recorded expenditure</span><strong>{financialAmount(dashboard.financeQuery.data.total_expense)}</strong></div>
              <div><span>Income less expenditure</span><strong>{financialAmount(dashboard.financeQuery.data.balance)}</strong></div>
            </div>
          ) : (
            <p className="dashboard-unavailable">Financial summary is unavailable.</p>
          )}
        </section>
      ) : null}
    </div>
  )
}

function EventDetails({ event }: { event: DashboardEvent }) {
  return (
    <dl className="dashboard-event-details__grid">
      <div><dt>Title</dt><dd>{event.title}</dd></div>
      <div><dt>Date</dt><dd>{formatEventDate(event.event_date)}</dd></div>
      <div><dt>Location</dt><dd>{event.location || 'Not provided'}</dd></div>
      <div><dt>Type</dt><dd>{event.type || 'Not provided'}</dd></div>
      <div><dt>Status</dt><dd>{event.status || 'Not provided'}</dd></div>
      <div><dt>Description</dt><dd>{event.description || 'Not provided'}</dd></div>
    </dl>
  )
}

