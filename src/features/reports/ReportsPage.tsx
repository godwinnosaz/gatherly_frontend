import { useState, type ReactNode } from 'react'
import { BarChart3, Building2, CalendarDays, Coins, HeartHandshake, UsersRound } from 'lucide-react'
import { ApiError } from '../../shared/api/api-error'
import { useTenantAuth } from '../../shared/auth/AuthProviders'
import { Badge } from '../../shared/components/Badge'
import { Button } from '../../shared/components/Button'
import { EmptyState, ErrorState, LoadingIndicator } from '../../shared/components/Feedback'
import { Input, Select } from '../../shared/components/FormControls'
import { PageHeader } from '../../shared/components/PageHeader'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../../shared/components/Table'
import type { EventsReport } from '../dashboard/dashboard-api'
import type { FollowUpStatus } from '../engagement/engagement-api'
import type { FinanceAmount } from '../finance/finance-api'
import {
  buildCsv,
  buildFinanceMonthlyTrend,
  downloadCsv,
  type CsvValue,
  type FinanceMonthlyTrend,
} from './reports-api'
import {
  useBranchOverview,
  useDateAttendanceReport,
  useEventsReport,
  useFinanceReport,
  useMembershipReport,
  useReportBranches,
  useReportCommunicationUsage,
  useReportDepartments,
  useReportFinanceAccounts,
  useReportFinanceCategories,
  useReportFollowUpAnalytics,
  useReportFollowUpCampaigns,
} from './use-reports'

type ReportTab = 'members' | 'attendance' | 'events' | 'finance' | 'branches' | 'engagement'

const organizationReportRoles = ['platform_admin', 'super_admin', 'pastor']
const attendanceReportRoles = ['super_admin', 'pastor']
const financeReportRoles = ['super_admin', 'pastor', 'fellowship_admin', 'president', 'finance_officer']
const branchReportRoles = ['super_admin', 'pastor', 'fellowship_coordinator']
const followUpReportRoles = ['super_admin', 'pastor', 'fellowship_admin', 'department_leader']
const branchWideRoles = ['platform_admin', 'super_admin', 'pastor']

const reportTabs: Array<{ id: ReportTab; label: string; icon: ReactNode }> = [
  { id: 'members', label: 'Members', icon: <UsersRound aria-hidden="true" size={16} /> },
  { id: 'attendance', label: 'Attendance', icon: <CalendarDays aria-hidden="true" size={16} /> },
  { id: 'events', label: 'Events', icon: <CalendarDays aria-hidden="true" size={16} /> },
  { id: 'finance', label: 'Finance', icon: <Coins aria-hidden="true" size={16} /> },
  { id: 'branches', label: 'Branches', icon: <Building2 aria-hidden="true" size={16} /> },
  { id: 'engagement', label: 'Engagement', icon: <HeartHandshake aria-hidden="true" size={16} /> },
]

function isValidDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const parsed = new Date(`${value}T00:00:00.000Z`)
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value
}

function isValidRange(startDate: string, endDate: string): boolean {
  return isValidDate(startDate) && isValidDate(endDate) && startDate <= endDate
}

function dateInputValue(value: Date): string {
  const local = new Date(value)
  local.setMinutes(local.getMinutes() - local.getTimezoneOffset())
  return local.toISOString().slice(0, 10)
}

function initialRange(days: number): { startDate: string; endDate: string } {
  const end = new Date()
  const start = new Date(end)
  start.setDate(start.getDate() - days + 1)
  return { startDate: dateInputValue(start), endDate: dateInputValue(end) }
}

function formatCount(value: number): string {
  return new Intl.NumberFormat().format(value)
}

function formatAmount(value: FinanceAmount | number): string {
  return String(value)
}

function formatMonth(value: string): string {
  const date = new Date(`${value}-01T00:00:00Z`)
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat(undefined, { month: 'short', year: 'numeric', timeZone: 'UTC' }).format(date)
}

function errorText(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.statusCode === 401) return 'Your session has expired. Sign in again to continue.'
    if (error.statusCode === 403) return 'Your account is not authorized to view this report.'
    return error.message
  }
  return error instanceof Error ? error.message : 'The report request could not be completed.'
}

function downloadReport(rows: ReadonlyArray<ReadonlyArray<CsvValue>>, name: string) {
  downloadCsv(buildCsv(rows), `gatherly-${name}.csv`)
}

function DateRangeFields({
  startDate,
  endDate,
  onStartDate,
  onEndDate,
}: {
  startDate: string
  endDate: string
  onStartDate: (value: string) => void
  onEndDate: (value: string) => void
}) {
  const valid = isValidRange(startDate, endDate)
  return (
    <div className="reports-date-filters" aria-label="Report date range">
      <Input
        id="report-start-date"
        label="Start date"
        max={endDate || undefined}
        onChange={(event) => onStartDate(event.target.value)}
        type="date"
        value={startDate}
      />
      <Input
        id="report-end-date"
        label="End date"
        min={startDate || undefined}
        onChange={(event) => onEndDate(event.target.value)}
        type="date"
        value={endDate}
      />
      {!valid ? <p className="reports-inline-error" role="alert">Choose a valid date range with the start on or before the end.</p> : null}
    </div>
  )
}

function SummaryCards({ items }: { items: Array<{ label: string; value: string; detail?: string }> }) {
  return (
    <div className="reports-summary-grid">
      {items.map((item) => (
        <article className="reports-summary-card" key={item.label}>
          <span>{item.label}</span>
          <strong>{item.value}</strong>
          {item.detail ? <small>{item.detail}</small> : null}
        </article>
      ))}
    </div>
  )
}

function ReportBarList({
  items,
  label,
}: {
  items: Array<{ label: string; value: number }>
  label: string
}) {
  const max = Math.max(0, ...items.map((item) => item.value))
  if (!items.length) {
    return <EmptyState title="No chart data" description="The API returned no values for this breakdown." />
  }
  return (
    <ul className="reports-bar-list" aria-label={label}>
      {items.map((item, index) => (
        <li key={`${item.label}-${index}`}>
          <div className="reports-bar-list__heading">
            <span>{item.label}</span>
            <strong>{formatCount(item.value)}</strong>
          </div>
          <div aria-hidden="true" className="reports-bar-list__track">
            <span style={{ width: max > 0 ? `${(item.value / max) * 100}%` : '0%' }} />
          </div>
        </li>
      ))}
    </ul>
  )
}

function FinanceCategoryTable({
  label,
  rows,
}: {
  label: string
  rows: Array<{ category_name: string | null; total: FinanceAmount }>
}) {
  return (
    <section className="reports-subpanel" aria-label={label}>
      <h3>{label}</h3>
      {rows.length ? (
        <div className="reports-table-scroll">
          <Table>
            <TableHead>
              <TableRow>
                <TableHeader>Category</TableHeader>
                <TableHeader>Server-reported amount</TableHeader>
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.map((row, index) => (
                <TableRow key={`${row.category_name}-${index}`}>
                  <TableCell>{row.category_name ?? 'Uncategorized'}</TableCell>
                  <TableCell>{String(row.total)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      ) : (
        <EmptyState title={`No ${label.toLowerCase()} data`} description="The API returned no category totals for this report." />
      )}
    </section>
  )
}

function FinanceTrendChart({ trend }: { trend: FinanceMonthlyTrend }) {
  return (
    <section className="reports-subpanel" aria-label="Monthly income and expenditure trend">
      <h3>Income and expenditure by month</h3>
      <p className="gatherly-muted">
        Derived with exact decimal arithmetic from every transaction row returned for these filters. All statuses are included as returned by the API.
      </p>
      {trend.unavailableReason ? (
        <p className="reports-inline-error" role="alert">{trend.unavailableReason}</p>
      ) : trend.points.length ? (
        <ul className="reports-finance-trend">
          {trend.points.map((point) => (
            <li key={point.month}>
              <strong>{formatMonth(point.month)}</strong>
              <div className="reports-finance-trend__series">
                <div><span>Income</span><b>{point.income}</b></div>
                <div aria-hidden="true" className="reports-bar-list__track">
                  <span style={{ width: `${point.incomeWidthPercent}%` }} />
                </div>
              </div>
              <div className="reports-finance-trend__series">
                <div><span>Expenditure</span><b>{point.expense}</b></div>
                <div aria-hidden="true" className="reports-bar-list__track">
                  <span className="reports-finance-trend__expense" style={{ width: `${point.expenseWidthPercent}%` }} />
                </div>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState title="No monthly transaction trend" description="The API returned no transaction rows for this report period." />
      )}
    </section>
  )
}

function MembersReport() {
  const [range, setRange] = useState(() => initialRange(365))
  const validRange = isValidRange(range.startDate, range.endDate)
  const query = useMembershipReport(range.startDate, range.endDate, validRange)
  const report = query.data

  return (
    <section className="reports-panel" aria-label="Member analytics">
      <div className="reports-panel__heading">
        <div>
          <h2>Member analytics</h2>
          <p>Current totals and status counts are tenant-wide; only new registrations use the selected dates.</p>
        </div>
        {report ? (
          <Button
            onClick={() => downloadReport([
              ['Metric', 'Value'],
              ['Current registered members', report.total_members],
              ['Currently active members', report.active_members],
              ['Currently inactive members', report.inactive_members],
              ['New members in selected range', report.new_in_range],
              ['New members by month', 'New members'],
              ...report.join_trend.map((point) => [point.month, point.new_members]),
              ['Membership status', 'Member count'],
              ...report.status_distribution.map((item) => [item.status, item.count]),
              ['Department assignments (top five)', 'Assignment count'],
              ...report.top_departments.map((item) => [item.department_name, item.member_count]),
            ], `members-${range.startDate}-to-${range.endDate}`)}
            type="button"
            variant="secondary"
          >
            Download CSV
          </Button>
        ) : null}
      </div>
      <DateRangeFields
        endDate={range.endDate}
        onEndDate={(endDate) => setRange((current) => ({ ...current, endDate }))}
        onStartDate={(startDate) => setRange((current) => ({ ...current, startDate }))}
        startDate={range.startDate}
      />
      {query.error ? (
        <ErrorState title="Unable to load member analytics" message={errorText(query.error)} action={
          <Button onClick={() => void query.refetch()} type="button" variant="secondary">Retry report</Button>
        } />
      ) : query.isLoading ? (
        <LoadingIndicator label="Loading member analytics" />
      ) : report ? (
        <>
          <SummaryCards items={[
            { label: 'Current registered members', value: formatCount(report.total_members) },
            { label: 'Currently active', value: formatCount(report.active_members) },
            { label: 'Currently inactive', value: formatCount(report.inactive_members) },
            { label: 'New in selected range', value: formatCount(report.new_in_range) },
          ]} />
          <div className="reports-chart-grid">
            <section className="reports-subpanel" aria-label="New member trend">
              <h3>New registrations by month</h3>
              <ReportBarList
                items={report.join_trend.map((point) => ({
                  label: formatMonth(point.month),
                  value: point.new_members,
                }))}
                label="New member count by month"
              />
            </section>
            <section className="reports-subpanel" aria-label="Membership status distribution">
              <h3>Current status distribution</h3>
              <ReportBarList
                items={report.status_distribution.map((item) => ({ label: item.status, value: item.count }))}
                label="Member count by status"
              />
            </section>
          </div>
          <section className="reports-subpanel" aria-label="Department membership">
            <h3>Department assignments · top five</h3>
            <p className="gatherly-muted">Counts are assignments; a member assigned to multiple departments can appear more than once.</p>
            <ReportBarList
              items={report.top_departments.map((item) => ({
                label: item.department_name,
                value: item.member_count,
              }))}
              label="Member assignments by department"
            />
          </section>
        </>
      ) : (
        <EmptyState title="Member analytics unavailable" description="The API returned no report data." />
      )}
    </section>
  )
}

function AttendanceReport() {
  const [range, setRange] = useState(() => initialRange(30))
  const [departmentId, setDepartmentId] = useState('')
  const validRange = isValidRange(range.startDate, range.endDate)
  const departmentsQuery = useReportDepartments(true)
  const query = useDateAttendanceReport({
    startDate: range.startDate,
    endDate: range.endDate,
    departmentId,
  }, validRange)
  const report = query.data
  const departmentName = departmentsQuery.data?.find((department) => department.department_id === departmentId)?.name

  return (
    <section className="reports-panel" aria-label="Attendance analytics">
      <div className="reports-panel__heading">
        <div>
          <h2>Attendance analytics</h2>
          <p>Session records by session date. The server rate is present records divided by saved attendance statuses, not expected attendees.</p>
        </div>
        {report ? (
          <Button
            onClick={() => downloadReport([
              ['Metric', 'Value'],
              ['Start date', report.start_date],
              ['End date', report.end_date],
              ['Department', departmentName ?? 'All departments'],
              ['Present records', report.total_present],
              ['Absent records', report.total_absent],
              ['Excused records', report.total_excused],
              ['Backend attendance rate (%)', report.attendance_rate],
            ], `attendance-${report.start_date}-to-${report.end_date}`)}
            type="button"
            variant="secondary"
          >
            Download CSV
          </Button>
        ) : null}
      </div>
      <DateRangeFields
        endDate={range.endDate}
        onEndDate={(endDate) => setRange((current) => ({ ...current, endDate }))}
        onStartDate={(startDate) => setRange((current) => ({ ...current, startDate }))}
        startDate={range.startDate}
      />
      <Select
        id="report-attendance-department"
        label="Department"
        onChange={(event) => setDepartmentId(event.target.value)}
        value={departmentId}
      >
        <option value="">All departments</option>
        {(departmentsQuery.data ?? []).map((department) => (
          <option key={department.department_id} value={department.department_id}>{department.name}</option>
        ))}
      </Select>
      {departmentsQuery.error ? (
        <ErrorState title="Unable to load departments" message={errorText(departmentsQuery.error)} />
      ) : query.error ? (
        <ErrorState title="Unable to load attendance analytics" message={errorText(query.error)} action={
          <Button onClick={() => void query.refetch()} type="button" variant="secondary">Retry report</Button>
        } />
      ) : query.isLoading ? (
        <LoadingIndicator label="Loading date-bounded attendance analytics" />
      ) : report ? (
        <>
          <SummaryCards items={[
            { label: 'Present records', value: formatCount(report.total_present) },
            { label: 'Absent records', value: formatCount(report.total_absent) },
            { label: 'Excused records', value: formatCount(report.total_excused) },
            { label: 'Present among saved statuses', value: `${report.attendance_rate}%` },
          ]} />
          <ReportBarList
            items={[
              { label: 'Present', value: report.total_present },
              { label: 'Absent', value: report.total_absent },
              { label: 'Excused', value: report.total_excused },
            ]}
            label="Attendance records by status"
          />
        </>
      ) : (
        <EmptyState title="No attendance analytics" description="The API returned no report data." />
      )}
    </section>
  )
}

function EventsReportPanel() {
  const query = useEventsReport(true)
  const report: EventsReport | undefined = query.data

  return (
    <section className="reports-panel" aria-label="Event analytics">
      <div className="reports-panel__heading">
        <div>
          <h2>Event analytics</h2>
          <p>Event counts are classified by date. This endpoint has no date/branch filter and does not provide event-status totals.</p>
        </div>
        {report ? (
          <Button
            onClick={() => downloadReport([
              ['Metric', 'Value'],
              ['Total events', report.total_events],
              ['Upcoming by date', report.upcoming_events_count],
              ['Past by date', report.past_events_count],
              ['Attendance by event session', 'Event date', 'Session', 'Present records', 'Recorded statuses', 'Backend rate (%)'],
              ...report.event_attendance_summary.map((row) => [
                row.event_title,
                row.event_date,
                row.session_title,
                row.present_count,
                row.total_records,
                row.attendance_rate,
              ]),
            ], 'events')}
            type="button"
            variant="secondary"
          >
            Download CSV
          </Button>
        ) : null}
      </div>
      {query.error ? (
        <ErrorState title="Unable to load event analytics" message={errorText(query.error)} action={
          <Button onClick={() => void query.refetch()} type="button" variant="secondary">Retry report</Button>
        } />
      ) : query.isLoading ? (
        <LoadingIndicator label="Loading event analytics" />
      ) : report ? (
        <>
          <SummaryCards items={[
            { label: 'Total events', value: formatCount(report.total_events) },
            { label: 'Upcoming by date', value: formatCount(report.upcoming_events_count) },
            { label: 'Past by date', value: formatCount(report.past_events_count) },
          ]} />
          <ReportBarList
            items={[
              { label: 'Upcoming by date', value: report.upcoming_events_count },
              { label: 'Past by date', value: report.past_events_count },
            ]}
            label="Event count by date category"
          />
          <section className="reports-subpanel" aria-label="Event attendance sessions">
            <h3>Attendance by event session</h3>
            <p className="gatherly-muted">Each row is one API-returned attendance session; this is separate from branch event check-in totals.</p>
            {report.event_attendance_summary.length ? (
              <div className="reports-table-scroll">
                <Table>
                  <TableHead>
                    <TableRow>
                      <TableHeader>Event</TableHeader>
                      <TableHeader>Date</TableHeader>
                      <TableHeader>Session</TableHeader>
                      <TableHeader>Present records</TableHeader>
                      <TableHeader>Saved statuses</TableHeader>
                      <TableHeader>Backend rate</TableHeader>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {report.event_attendance_summary.map((row, index) => (
                      <TableRow key={`${row.event_id}-${row.event_date}-${index}`}>
                        <TableCell>{row.event_title}</TableCell>
                        <TableCell>{row.event_date}</TableCell>
                        <TableCell>{row.session_title}</TableCell>
                        <TableCell>{formatCount(row.present_count)}</TableCell>
                        <TableCell>{formatCount(row.total_records)}</TableCell>
                        <TableCell>{row.attendance_rate}%</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            ) : (
              <EmptyState title="No event attendance sessions" description="The API returned no sessions with attendance records." />
            )}
          </section>
        </>
      ) : (
        <EmptyState title="No event analytics" description="The API returned no report data." />
      )}
    </section>
  )
}

function FinanceReportPanel({ role }: { role: string }) {
  const canView = financeReportRoles.includes(role)
  const requiresBranch = !branchWideRoles.includes(role)
  const branchesQuery = useReportBranches(canView)
  const categoriesQuery = useReportFinanceCategories(canView)
  const accountsQuery = useReportFinanceAccounts(canView && !requiresBranch)
  const [range, setRange] = useState(() => initialRange(30))
  const [branchId, setBranchId] = useState('')
  const [accountId, setAccountId] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const validRange = isValidRange(range.startDate, range.endDate)
  const hasScope = !requiresBranch || Boolean(branchId)
  const query = useFinanceReport({
    startDate: range.startDate,
    endDate: range.endDate,
    accountId,
    categoryId,
    branchId,
  }, canView && validRange && hasScope)
  const report = query.data
  const monthlyTrend = report ? buildFinanceMonthlyTrend(report.transactions) : null
  const categories = [
    ...(categoriesQuery.data?.income ?? []),
    ...(categoriesQuery.data?.expense ?? []),
  ]

  if (!canView) {
    return <ErrorState title="Finance report access restricted" message="Your role is not permitted to view finance reports." />
  }

  const downloadFinanceReport = () => {
    if (!report) return
    downloadReport([
      ['Report period', `${report.start_date} to ${report.end_date}`],
      ['Currency', 'Not provided by finance report API'],
      ['API-reported income', String(report.total_income)],
      ['API-reported expenditure', String(report.total_expense)],
      ['API-reported period balance', String(report.balance)],
      ['Income by category', 'Amount'],
      ...report.income_by_category.map((row) => [row.category_name ?? 'Uncategorized', String(row.total)]),
      ['Expenses by category', 'Amount'],
      ...report.expense_by_category.map((row) => [row.category_name ?? 'Uncategorized', String(row.total)]),
      ['Current active account balances', 'Account balance'],
      ...report.account_breakdown.map((account) => [account.account_name, String(account.current_balance)]),
      ['Monthly trend derived from returned transactions'],
      ['Month', 'Income', 'Expenditure'],
      ...(monthlyTrend?.points ?? []).map((point) => [point.month, point.income, point.expense]),
      ...(monthlyTrend?.unavailableReason ? [['Monthly trend unavailable', monthlyTrend.unavailableReason]] : []),
    ], `finance-${report.start_date}-to-${report.end_date}`)
  }

  return (
    <section className="reports-panel" aria-label="Financial analytics">
      <div className="reports-panel__heading">
        <div>
          <h2>Financial analytics</h2>
          <p>Server-reported totals are preserved. The report does not include currency metadata or filter totals by transaction status.</p>
        </div>
        {report ? <Button onClick={downloadFinanceReport} type="button" variant="secondary">Download CSV</Button> : null}
      </div>
      <DateRangeFields
        endDate={range.endDate}
        onEndDate={(endDate) => setRange((current) => ({ ...current, endDate }))}
        onStartDate={(startDate) => setRange((current) => ({ ...current, startDate }))}
        startDate={range.startDate}
      />
      {requiresBranch && branchesQuery.error ? (
        <ErrorState title="Unable to load accessible branches" message={errorText(branchesQuery.error)} />
      ) : (
        <Select
          disabled={branchesQuery.isLoading || Boolean(branchesQuery.error)}
          id="report-finance-branch"
          label="Branch context"
          onChange={(event) => {
            setBranchId(event.target.value)
            setAccountId('')
          }}
          value={branchId}
        >
          {!requiresBranch ? <option value="">All accessible branches</option> : <option value="">Choose an accessible branch</option>}
          {(branchesQuery.data ?? []).map((branch) => (
            <option key={branch.branch_id} value={branch.branch_id}>{branch.name}</option>
          ))}
        </Select>
      )}
      {!requiresBranch && branchesQuery.error ? (
        <p className="reports-inline-error" role="alert">
          The optional branch filter is unavailable: {errorText(branchesQuery.error)} The report will use the default accessible scope.
        </p>
      ) : null}
      <div className="reports-filters">
        <Select
          disabled={!hasScope || categoriesQuery.isLoading || Boolean(categoriesQuery.error)}
          id="report-finance-category"
          label="Category"
          onChange={(event) => setCategoryId(event.target.value)}
          value={categoryId}
        >
          <option value="">All categories</option>
          {categories.map((category) => (
            <option key={category.category_id} value={category.category_id}>{category.name} · {category.type}</option>
          ))}
        </Select>
        {!requiresBranch ? (
          <Select
            disabled={accountsQuery.isLoading || Boolean(accountsQuery.error)}
            id="report-finance-account"
            label="Account"
            onChange={(event) => setAccountId(event.target.value)}
            value={accountId}
          >
            <option value="">All accounts</option>
            {(accountsQuery.data ?? []).map((account) => (
              <option key={account.account_id} value={account.account_id}>{account.account_name}</option>
            ))}
          </Select>
        ) : null}
      </div>
      {categoriesQuery.error ? (
        <p className="reports-inline-error" role="alert">The category filter is unavailable: {errorText(categoriesQuery.error)}</p>
      ) : null}
      {!requiresBranch && accountsQuery.error ? (
        <p className="reports-inline-error" role="alert">The account filter is unavailable: {errorText(accountsQuery.error)}</p>
      ) : null}
      {requiresBranch && !branchId ? (
        <p className="gatherly-muted">Select an accessible branch before loading financial data.</p>
      ) : query.error ? (
        <ErrorState title="Unable to load financial analytics" message={errorText(query.error)} action={
          <Button onClick={() => void query.refetch()} type="button" variant="secondary">Retry report</Button>
        } />
      ) : query.isLoading ? (
        <LoadingIndicator label="Loading financial analytics" />
      ) : report ? (
        <>
          <SummaryCards items={[
            { label: 'Income in selected report', value: formatAmount(report.total_income), detail: 'Currency not supplied by API' },
            { label: 'Expenditure in selected report', value: formatAmount(report.total_expense), detail: 'Currency not supplied by API' },
            { label: 'Server-reported period balance', value: formatAmount(report.balance), detail: 'Not the current account balance' },
          ]} />
          <div className="reports-chart-grid">
            <FinanceCategoryTable label="Income by category" rows={report.income_by_category} />
            <FinanceCategoryTable label="Expenses by category" rows={report.expense_by_category} />
          </div>
          {monthlyTrend ? <FinanceTrendChart trend={monthlyTrend} /> : null}
          <section className="reports-subpanel" aria-label="Current active account balances">
            <h3>Current active account balances</h3>
            <p className="gatherly-muted">These balances are current account values returned by the API, not date-range totals.</p>
            {report.account_breakdown.length ? (
              <div className="reports-table-scroll">
                <Table>
                  <TableHead>
                    <TableRow>
                      <TableHeader>Account</TableHeader>
                      <TableHeader>Type</TableHeader>
                      <TableHeader>Opening balance</TableHeader>
                      <TableHeader>Current balance</TableHeader>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {report.account_breakdown.map((account) => (
                      <TableRow key={account.account_id}>
                        <TableCell>{account.account_name}</TableCell>
                        <TableCell>{account.account_type}</TableCell>
                        <TableCell>{String(account.opening_balance)}</TableCell>
                        <TableCell>{String(account.current_balance)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            ) : (
              <EmptyState title="No active account breakdown" description="The API returned no active accounts for this scope." />
            )}
          </section>
        </>
      ) : (
        <EmptyState title="No financial analytics" description="The API returned no report data." />
      )}
    </section>
  )
}

function BranchReportPanel({ role }: { role: string }) {
  const canView = branchReportRoles.includes(role)
  const query = useBranchOverview(canView)
  const overview = query.data
  const branches = overview?.branches ?? []

  if (!canView) {
    return <ErrorState title="Branch report access restricted" message="Branch performance is available only to roles authorized for network overview." />
  }
  return (
    <section className="reports-panel" aria-label="Branch performance">
      <div className="reports-panel__heading">
        <div>
          <h2>Branch performance</h2>
          <p>Metrics come from the network overview, restricted to branches accessible to this account.</p>
        </div>
        {branches.length ? (
          <Button
            onClick={() => downloadReport([
              ['Branch', 'Status', 'Members', 'Upcoming events', 'Branch attendance records'],
              ...branches.map((branch) => [
                branch.name,
                branch.status,
                branch.member_count,
                branch.upcoming_events_count,
                branch.attendance_count,
              ]),
            ], 'branch-performance')}
            type="button"
            variant="secondary"
          >
            Download CSV
          </Button>
        ) : null}
      </div>
      {query.error ? (
        <ErrorState title="Unable to load branch performance" message={errorText(query.error)} action={
          <Button onClick={() => void query.refetch()} type="button" variant="secondary">Retry report</Button>
        } />
      ) : query.isLoading ? (
        <LoadingIndicator label="Loading authorized branch performance" />
      ) : overview && branches.length ? (
        <>
          <SummaryCards items={[
            { label: 'Accessible branches', value: formatCount(overview.total_fellowships) },
            { label: 'Members across returned branches', value: formatCount(overview.total_members) },
            { label: 'Upcoming events', value: formatCount(overview.upcoming_events) },
          ]} />
          <div className="reports-table-scroll">
            <Table>
              <TableHead>
                <TableRow>
                  <TableHeader>Branch</TableHeader>
                  <TableHeader>Status</TableHeader>
                  <TableHeader>Members</TableHeader>
                  <TableHeader>Upcoming events</TableHeader>
                  <TableHeader>Attendance records</TableHeader>
                </TableRow>
              </TableHead>
              <TableBody>
                {branches.map((branch) => (
                  <TableRow key={branch.branch_id}>
                    <TableCell>{branch.name}</TableCell>
                    <TableCell><Badge tone={branch.status === 'active' ? 'brand' : 'neutral'}>{branch.status}</Badge></TableCell>
                    <TableCell>{formatCount(branch.member_count)}</TableCell>
                    <TableCell>{formatCount(branch.upcoming_events_count)}</TableCell>
                    <TableCell>{formatCount(branch.attendance_count)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <p className="gatherly-muted">Branch attendance counts come from the network overview’s separate branch attendance table; they are not attendance-session status records.</p>
        </>
      ) : (
        <EmptyState title="No accessible branch records" description="The authorized API returned no branches for this account." />
      )}
    </section>
  )
}

function EngagementReportPanel({ role }: { role: string }) {
  const canViewCampaigns = followUpReportRoles.includes(role)
  const canViewUsage = ['super_admin', 'pastor'].includes(role)
  const requiresBranch = canViewCampaigns && !branchWideRoles.includes(role)
  const branchesQuery = useReportBranches(canViewCampaigns)
  const [branchId, setBranchId] = useState('')
  const [status, setStatus] = useState<FollowUpStatus | 'all'>('all')
  const [page, setPage] = useState(1)
  const [campaignId, setCampaignId] = useState('')
  const [period, setPeriod] = useState(() => new Date().toISOString().slice(0, 7))
  const campaignQuery = useReportFollowUpCampaigns(
    { page, status, branchId },
    canViewCampaigns && (!requiresBranch || Boolean(branchId)),
  )
  const analyticsQuery = useReportFollowUpAnalytics(
    campaignId,
    branchId,
    canViewCampaigns && Boolean(campaignId) && (!requiresBranch || Boolean(branchId)),
  )
  const validPeriod = /^\d{4}-(0[1-9]|1[0-2])$/.test(period)
  const usageQuery = useReportCommunicationUsage(period, canViewUsage && validPeriod)
  const campaigns = campaignQuery.data?.campaigns ?? []
  const analytics = analyticsQuery.data
  const usage = usageQuery.data

  if (!canViewCampaigns && !canViewUsage) {
    return <ErrorState title="Engagement report access restricted" message="Your role is not permitted to view follow-up analytics or tenant-wide communication usage." />
  }

  return (
    <section className="reports-panel" aria-label="Engagement and communication analytics">
      {canViewCampaigns ? (
        <section className="reports-subpanel" aria-label="Follow-up campaign analytics">
          <div className="reports-panel__heading">
            <div>
              <h2>Follow-up campaign analytics</h2>
              <p>Aggregate campaign totals only. Execution details and the unscoped execution-history endpoint are not requested.</p>
            </div>
            {analytics ? (
              <Button
                onClick={() => downloadReport([
                  ['Metric', 'Value'],
                  ['Total executions', analytics.total_executions],
                  ['Scheduled', analytics.scheduled],
                  ['Processing', analytics.processing],
                  ['Sent', analytics.sent],
                  ['Delivered', analytics.delivered],
                  ['Failed', analytics.failed],
                  ['Cancelled', analytics.cancelled],
                  ['Skipped', analytics.skipped],
                  ['Retries', analytics.retry_count],
                  ['Delivery rate (%)', analytics.delivery_rate],
                  ['Failure rate (%)', analytics.failure_rate],
                ], `follow-up-${campaignId}`)}
                type="button"
                variant="secondary"
              >
                Download CSV
              </Button>
            ) : null}
          </div>
          {branchesQuery.error ? (
            <ErrorState title="Unable to load accessible branches" message={errorText(branchesQuery.error)} />
          ) : requiresBranch || branchesQuery.data?.length ? (
            <Select
              disabled={branchesQuery.isLoading}
              id="report-follow-up-branch"
              label="Branch context"
              onChange={(event) => {
                setBranchId(event.target.value)
                setCampaignId('')
                setPage(1)
              }}
              value={branchId}
            >
              {!requiresBranch ? <option value="">All accessible branches</option> : <option value="">Choose an accessible branch</option>}
              {(branchesQuery.data ?? []).map((branch) => (
                <option key={branch.branch_id} value={branch.branch_id}>{branch.name}</option>
              ))}
            </Select>
          ) : null}
          <div className="reports-filters">
            <Select
              disabled={requiresBranch && !branchId}
              id="report-follow-up-status"
              label="Campaign status"
              onChange={(event) => {
                setStatus(event.target.value as FollowUpStatus | 'all')
                setCampaignId('')
                setPage(1)
              }}
              value={status}
            >
              <option value="all">All statuses</option>
              {(['draft', 'active', 'paused', 'completed', 'archived'] as FollowUpStatus[]).map((value) => (
                <option key={value} value={value}>{value}</option>
              ))}
            </Select>
            <Select
              disabled={!campaigns.length}
              id="report-follow-up-campaign"
              label="Campaign"
              onChange={(event) => setCampaignId(event.target.value)}
              value={campaignId}
            >
              <option value="">Choose a campaign</option>
              {campaigns.map((campaign) => (
                <option key={campaign.campaign_id} value={campaign.campaign_id}>
                  {campaign.name} · {campaign.status}
                </option>
              ))}
            </Select>
          </div>
          {requiresBranch && !branchId ? (
            <p className="gatherly-muted">Choose an accessible branch to load branch-scoped campaigns.</p>
          ) : campaignQuery.error ? (
            <ErrorState title="Unable to load follow-up campaigns" message={errorText(campaignQuery.error)} action={
              <Button onClick={() => void campaignQuery.refetch()} type="button" variant="secondary">Retry campaigns</Button>
            } />
          ) : campaignQuery.isLoading ? (
            <LoadingIndicator label="Loading follow-up campaigns" />
          ) : campaigns.length ? (
            <div className="reports-pagination">
              <Button disabled={page <= 1} onClick={() => {
                setPage((current) => current - 1)
                setCampaignId('')
              }} type="button" variant="secondary">Previous</Button>
              <span>Page {campaignQuery.data?.pagination.page} of {campaignQuery.data?.pagination.pages} · {campaignQuery.data?.pagination.total} campaigns</span>
              <Button disabled={page >= (campaignQuery.data?.pagination.pages ?? 1)} onClick={() => {
                setPage((current) => current + 1)
                setCampaignId('')
              }} type="button" variant="secondary">Next</Button>
            </div>
          ) : (
            <EmptyState title="No follow-up campaigns" description="The API returned no campaigns for this branch and status." />
          )}
          {campaignId ? (
            analyticsQuery.error ? (
              <ErrorState title="Unable to load campaign analytics" message={errorText(analyticsQuery.error)} action={
                <Button onClick={() => void analyticsQuery.refetch()} type="button" variant="secondary">Retry analytics</Button>
              } />
            ) : analyticsQuery.isLoading ? (
              <LoadingIndicator label="Loading aggregate campaign analytics" />
            ) : analytics ? (
              <>
                <SummaryCards items={[
                  { label: 'Total executions', value: formatCount(analytics.total_executions) },
                  { label: 'Delivered', value: formatCount(analytics.delivered) },
                  { label: 'Failed', value: formatCount(analytics.failed) },
                  { label: 'Server delivery rate', value: `${analytics.delivery_rate}%` },
                ]} />
                <ReportBarList
                  items={[
                    { label: 'Scheduled', value: analytics.scheduled },
                    { label: 'Processing', value: analytics.processing },
                    { label: 'Sent', value: analytics.sent },
                    { label: 'Delivered', value: analytics.delivered },
                    { label: 'Failed', value: analytics.failed },
                    { label: 'Cancelled', value: analytics.cancelled },
                    { label: 'Skipped', value: analytics.skipped },
                  ]}
                  label="Follow-up execution counts by status"
                />
                <p className="gatherly-muted">The backend rate denominator is eligible delivery attempts (delivered + failed + sent).</p>
              </>
            ) : null
          ) : null}
        </section>
      ) : null}

      {canViewUsage ? (
        <section className="reports-subpanel" aria-label="Communication usage analytics">
          <div className="reports-panel__heading">
            <div>
              <h2>Communication usage</h2>
              <p>Tenant-wide monthly usage. Recent records are capped, so only complete API summary/channel aggregates are shown.</p>
            </div>
            {usage ? (
              <Button
                onClick={() => downloadReport([
                  ['Metric', 'Value'],
                  ['Period', usage.period],
                  ['Recipients', usage.summary.total_recipients],
                  ['Estimated cost NGN', usage.summary.total_estimated_cost_ngn],
                  ['Server-reported actual cost NGN (may include estimates)', usage.summary.total_actual_cost_ngn],
                  ['Channel', 'Dispatches', 'Recipients', 'Estimated cost NGN', 'Server-reported cost NGN', 'Failed dispatches'],
                  ...usage.channels.map((channel) => [
                    channel.channel,
                    channel.total_dispatches,
                    channel.total_recipients,
                    channel.total_estimated_cost,
                    channel.total_actual_cost,
                    channel.failed_dispatches,
                  ]),
                ], `communication-usage-${period}`)}
                type="button"
                variant="secondary"
              >
                Download CSV
              </Button>
            ) : null}
          </div>
          <Input
            id="report-communication-period"
            label="Usage period"
            onChange={(event) => setPeriod(event.target.value)}
            type="month"
            value={period}
          />
          {!validPeriod ? (
            <p className="reports-inline-error" role="alert">Choose a valid month.</p>
          ) : usageQuery.error ? (
            <ErrorState title="Unable to load communication usage" message={errorText(usageQuery.error)} action={
              <Button onClick={() => void usageQuery.refetch()} type="button" variant="secondary">Retry usage</Button>
            } />
          ) : usageQuery.isLoading ? (
            <LoadingIndicator label="Loading communication usage" />
          ) : usage ? (
            <>
              <SummaryCards items={[
                { label: 'Recipients', value: formatCount(usage.summary.total_recipients) },
                { label: 'Estimated cost', value: `${usage.summary.currency} ${usage.summary.total_estimated_cost_ngn}` },
                { label: 'Server-reported actual cost', value: `${usage.summary.currency} ${usage.summary.total_actual_cost_ngn}`, detail: 'May include estimates' },
              ]} />
              <ReportBarList
                items={usage.channels.map((channel) => ({
                  label: channel.channel,
                  value: channel.total_recipients,
                }))}
                label="Communication recipients by channel"
              />
            </>
          ) : (
            <EmptyState title="No communication usage report" description="The API returned no usage summary." />
          )}
        </section>
      ) : null}
    </section>
  )
}

export function ReportsPage() {
  const { user } = useTenantAuth()
  const role = typeof user?.role === 'string' ? user.role : ''
  const tabs = reportTabs.filter((tab) => {
    switch (tab.id) {
      case 'members':
      case 'events':
        return organizationReportRoles.includes(role)
      case 'attendance':
        return attendanceReportRoles.includes(role)
      case 'finance':
        return financeReportRoles.includes(role)
      case 'branches':
        return branchReportRoles.includes(role)
      case 'engagement':
        return followUpReportRoles.includes(role) || ['super_admin', 'pastor'].includes(role)
    }
  })
  const [selectedTab, setSelectedTab] = useState<ReportTab | ''>('')
  const activeTab = tabs.some((tab) => tab.id === selectedTab)
    ? selectedTab as ReportTab
    : tabs[0]?.id

  return (
    <div className="reports-page">
      <PageHeader
        title="Reports and analytics"
        description="Explore verified organization reports with the filters and access scope supported by the Gatherly API."
        action={<BarChart3 aria-hidden="true" size={20} />}
      />
      {tabs.length ? (
        <>
          <div aria-label="Report categories" className="reports-tabs" role="tablist">
            {tabs.map((tab) => (
              <button
                aria-controls={`report-panel-${tab.id}`}
                aria-selected={activeTab === tab.id}
                className="reports-tab"
                id={`report-tab-${tab.id}`}
                key={tab.id}
                onClick={() => setSelectedTab(tab.id)}
                role="tab"
                type="button"
              >
                {tab.icon}
                {tab.label}
              </button>
            ))}
          </div>
          <div
            aria-labelledby={`report-tab-${activeTab}`}
            className="reports-content"
            id={`report-panel-${activeTab}`}
            role="tabpanel"
          >
            {activeTab === 'members' ? <MembersReport /> : null}
            {activeTab === 'attendance' ? <AttendanceReport /> : null}
            {activeTab === 'events' ? <EventsReportPanel /> : null}
            {activeTab === 'finance' ? <FinanceReportPanel role={role} /> : null}
            {activeTab === 'branches' ? <BranchReportPanel role={role} /> : null}
            {activeTab === 'engagement' ? <EngagementReportPanel role={role} /> : null}
          </div>
        </>
      ) : (
        <ErrorState title="Report access restricted" message="Your organization role is not permitted to view the available reports." />
      )}
    </div>
  )
}
