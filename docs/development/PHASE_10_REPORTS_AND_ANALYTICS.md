# Phase 10: Reports and Analytics

## Pre-implementation contract inventory

This inventory was prepared before Phase 10 feature implementation by
inspecting `API.md`, the `Reports`, `Intelligence`, `Attendance`, `Branches`,
`Members`, and `Communication` controllers, `Authorization`, the report and
analytics model queries, relevant API services, and the existing dashboard,
finance, attendance, event, engagement, and communications screens.

The frontend API client remains configured for
`https://apiv.gatherly.com.ng/api`. No new endpoint or response field is
assumed below.

### Report endpoints

| Method and path | Verified contract, scope, and caveats |
|---|---|
| `GET /reports/summary` | Requires `finance.account.manage`; resolves an authorized effective branch and checks financial branch-schema support. Returns `total_members`, `total_events`, `total_income`, `total_expense`, `current_balance`, `pending_budget_requests`, `attendance_rate`, and `branch_id`. Not used by Phase 10; the Dashboard uses its existing finance/membership/event services instead. |
| `GET /reports/finance?start_date=&end_date=&account_id=&category_id=` | Requires `finance.account.manage`; resolves/validates effective branch context and financial branch ownership; date range validated (defaults to trailing 30 days). Account/category IDs are checked tenant-wide. Response contains start/end, server totals (`total_income`, `total_expense`, `balance`), category totals, all matching transactions, and active account breakdown. It is not paginated; account breakdown is not date-based. Existing Finance UI already calls this endpoint. |
| `GET /reports/attendance?start_date=&end_date=&department_id=` | Requires `attendance.mark` and organization-wide access (`platform_admin`, `super_admin`, or `pastor`); validates dates and checks department ownership. Response contains present/absent/excused counts, a rate calculated as present attendance records divided by saved attendance statuses, and `member_attendance_summary` with member names/counts. No branch filter. Phase 10 sends only the supported filters and drops member-level data in the response parser. |
| `GET /reports/events` | Requires organization-wide access (`platform_admin`, `super_admin`, or `pastor`). Returns tenant-wide total/upcoming/past event counts, up to 10 upcoming and 10 past event rows, and attendance aggregates grouped by attendance session. Counts are by date (events of any status), not status totals; session attendance rate is present records divided by saved status records, not an expected-attendee denominator. The Dashboard and Phase 10 call this endpoint without filters. |
| `GET /reports/departments` | Requires `finance.account.manage` and organization-wide access. Returns department count, department member-assignment counts, and active finance-account balances by department. Not used by Phase 10. |
| `GET /reports/members?start_date=&end_date=` | Requires organization-wide access (`platform_admin`, `super_admin`, or `pastor`); dates validated (default trailing 365 days). Returns current total/active/inactive member counts and status distribution, new joins in the selected range and monthly join trend, plus top-five departments. The date range applies to new-join metrics, not current totals/status distribution. No branch filter. The Dashboard and Phase 10 use this endpoint only for organization-wide views. |
| `GET /reports/export?type=members|attendance|finance&start_date=&end_date=` | Unsupported types are rejected. `finance` requires `finance.account.manage` and effective finance branch scope; `attendance` requires `attendance.mark` and organization-wide access; `members` requires organization-wide access. The export has no `account_id`/`category_id` filters. The member export includes names/contact details and ignores date/branch filters. The attendance export expects `sessions`/`summary` fields not returned by `getAttendanceReport`, so it does not produce the advertised session rows. Not used by Phase 10. |

### Other relevant analytics endpoints

| Method and path | Verified contract, scope, and decision |
|---|---|
| `GET /attendance/summary` | Requires `attendance.mark` and tenant-wide branch access; returns present, absent, excused, total, and server-calculated attendance rate from attendance records. Branch context is rejected with HTTP 501 because the attendance schema lacks branch ownership. No date/event/session filters. Safe aggregate source for the organization-wide Attendance overview. |
| `GET /branches/overview` | Requires `network.overview`; server restricts results to accessible branches. Roles are `super_admin`, `pastor`, `fellowship_coordinator`. Returns branch-level member counts, event/attendance summaries, regions and organization totals. The Dashboard already consumes it for authorized users. |
| `GET /members/followUps?page=&limit=&status=` | Requires `members.followups.view`; tenant token and optional `X-Branch-ID` scope; paginated campaign rows and pagination metadata. Department leaders require branch scope. Reuse for campaign selection only. |
| `GET /members/followUpAnalytics/{id}` | Requires `members.followups.view`; checks tenant campaign and branch access. Returns aggregate execution counts, retries, delivery/failure rates and eligible attempts. Does not expose execution details. Safe engagement analytics source; the UI will not call `/members/followUpExecutions/{id}`. |
| `GET /communication/usage?period=YYYY-MM` | Tenant authentication only; invalid period falls back to the current month. Returns server-reported estimated/actual NGN usage totals, channel aggregates and at most 50 recent usage records. It has no branch filter or role-specific authorization. The frontend will only query this tenant-wide metric for organization-wide report roles; recent communication content is not returned by this service. |
| `GET /intelligence/commandCenter` | Tenant authentication only; returns tenant-wide membership, event, and finance aggregates, including computed net balance, without the finance permission. Not used. |
| `GET /intelligence/finance` | Requires `finance.account.manage` and financial branch scope; returns six-month totals/category/payment-method trends without a date filter. Overlaps with the date-filtered finance report. |
| `GET /intelligence/attendance` | Tenant authentication only; no branch filter; includes member names in top/at-risk lists. Not used. |
| `GET /intelligence/engagement?limit=` | Tenant authentication only; no branch filter; returns member contact details, engagement scores and inactivity alerts. Not used. |
| `GET /intelligence/branches` | Tenant authentication only; no accessible-branch filtering. Its inspected attendance joins do not constrain all counted records to the 30-day session window. Not used; the permission-checked `/branches/overview` is preferred. |

Notifications have no analytics endpoint. Do not derive notification or SMS
delivery statistics from an unpaginated/limited record list. The standalone
follow-up execution-history endpoint is explicitly excluded because its
controller lacks a branch-access check.

### Existing frontend overlap and implementation boundaries

- Dashboard already displays membership status/trend, department assignments,
  upcoming event counts/list, authorized branch overview, and an authorized
  all-time attendance summary.
- Finance already displays a date-filtered finance report, income/expense
  categories, accounts, and a complete (unpaginated) transaction result from
  `/reports/finance`.
- Engagement exposes follow-up campaign data; Communications shows monthly
  communication usage. Phase 10 will reuse their existing services and not
  expose message content or execution-history records.
- Backend report endpoints that lack a branch filter are restricted to
  organization-wide roles (`platform_admin`, `super_admin`, `pastor`) in both
  the report controller where changed and the frontend. Finance remains gated
  by `finance.account.manage` and effective branch access, branch overview by
  `network.overview`, and campaign analytics by `members.followups.view`.
- The API does not expose age/gender distributions, event cancellation
  totals, expected-attendance denominators, event/session report filters,
  period comparisons, or global notification analytics. Omit these metrics.
- The backend has no reliable export contract for member/attendance reports.
  Finance's report response is unpaginated for its selected filters; a client
  export must be limited to the authorized aggregates actually shown and must
  not imply it is a separate full ledger.

## Features implemented

- Added `/app/reports` to tenant navigation with report tabs gated by the
  current organization role. The production API configuration is unchanged.
- Member analytics use server-provided current totals/status distribution,
  date-bounded new joins, monthly trend, and top-five department assignments.
  Department counts are labeled assignments because a person may belong to
  multiple departments.
- Attendance analytics show only aggregate present/absent/excused values and
  the backend's saved-status rate. The response parser intentionally omits
  `member_attendance_summary`; the UI supports the API's date and department
  filters, not branch/session/event filters.
- Event analytics display total/upcoming/past-by-date counts and the returned
  per-session attendance aggregates. Session records are kept separate from
  branch overview check-ins.
- Financial analytics support date, account, category, and explicit branch
  context where available. The monthly income/expenditure chart is summed
  from the complete transaction rows returned for the selected filters using
  exact decimal-string arithmetic; it includes every returned transaction
  status because the endpoint has no status filter. Server period totals and
  balances remain authoritative and are never recalculated. Branch-scoped
  roles must choose an accessible branch, and the UI does not request the
  account list for those roles because the accounts endpoint returns HTTP 501
  for branch-scoped access.
- Branch performance uses `/branches/overview`, which returns only accessible
  branch rows. Organization totals are taken directly from the server;
  attendance values are identified as branch check-in records, not session
  attendance statuses.
- Follow-up report controls reuse the paginated campaign list and request
  aggregate campaign analytics with campaign/branch context. No execution
  details or private pastoral notes are requested.
- Communication usage uses server monthly/channel aggregates only for
  `super_admin` and `pastor`; capped recent records are not presented.
- Loading, empty, error, retry, date validation, branch selection, pagination,
  role restrictions, and responsive layouts are implemented.

## API requests and response fields used

| Frontend request | Request contract | Response fields consumed |
|---|---|---|
| `GET /reports/members` | `start_date`, `end_date` query parameters; tenant token; organization-wide role | `start_date`, `end_date`, `total_members`, `active_members`, `inactive_members`, `new_in_range`, `join_trend[{month,new_members}]`, `status_distribution[{status,count}]`, `top_departments[{department_name,member_count}]` |
| `GET /reports/attendance` | `start_date`, `end_date`, optional `department_id`; tenant token; `attendance.mark`; organization-wide role | `start_date`, `end_date`, `total_present`, `total_absent`, `total_excused`, `attendance_rate`; `member_attendance_summary` is validated as an array, then discarded |
| `GET /reports/events` | No query filters; tenant token; organization-wide role | `total_events`, `upcoming_events_count`, `past_events_count`, event rows (`event_id`, `title`, `event_date`, `location`), `event_attendance_summary[{event_id,event_title,event_date,session_title,present_count,total_records,attendance_rate}]` |
| `GET /reports/finance` | `start_date`, `end_date`; optional `account_id`, `category_id`; optional `X-Branch-ID`; tenant token; `finance.account.manage` and authorized effective branch scope | `start_date`, `end_date`, `total_income`, `total_expense`, `balance`, `income_by_category`, `expense_by_category`, `account_breakdown`. The response also contains transactions, but the report page does not display or export transaction rows. |
| `GET /finance/categories` | Tenant token; queried for finance report filters | `income[]`, `expense[]` category IDs/names/types |
| `GET /finance/accounts` | Tenant token; queried only for organization-wide finance roles | Finance account IDs/names for the optional filter |
| `GET /branches` | Tenant token; status defaults to `all`; queried for authorized branch selectors | Accessible branch IDs and names; branch-scoped users receive only their accessible branches |
| `GET /branches/overview` | Tenant token; `network.overview` | Server totals and accessible `branches[{branch_id,name,status,member_count,upcoming_events_count,attendance_count}]` |
| `GET /departments` | Tenant token; queried for the attendance department filter | Department IDs/names |
| `GET /members/followUps` | `page`, `limit=25`, optional `status`; tenant token and optional `X-Branch-ID`; `members.followups.view` | `campaigns[]` plus pagination metadata. Only campaign IDs/names/statuses are used for selection. |
| `GET /members/followUpAnalytics/{campaignId}` | Campaign ID path; tenant token and optional `X-Branch-ID`; `members.followups.view` | Aggregate executions/status counts, retries, delivery rate and failure rate |
| `GET /communication/usage` | `period=YYYY-MM`; tenant token; UI restricted to `super_admin`/`pastor` | `summary{total_recipients,total_estimated_cost_ngn,total_actual_cost_ngn,currency}` and `channels[{channel,total_dispatches,total_recipients,total_estimated_cost,total_actual_cost,failed_dispatches}]`. No recent record rows are presented. |

No separate analytics endpoint was added. Existing `/attendance/summary`,
dashboard reports, finance report, branch overview, engagement campaign list,
and communication usage services are reused where applicable.

The finance monthly trend groups the full unpaginated transaction array by
`transaction_date` month and `type`, sums `DECIMAL(12,2)` string amounts as
integer cents, and sorts month labels ascending. It does not infer a currency
or omit pending/cancelled rows. If any amount is returned as a JavaScript
number or an invalid decimal/date, the trend is omitted with an explicit
message to avoid silently introducing precision loss. Displayed server
period/category/account totals are not recalculated.

## Permissions, scope, and calculations

- Organization-wide member, event and attendance reports are exposed only to
  `platform_admin`, `super_admin`, and `pastor`. Attendance additionally
  requires `attendance.mark`; member/event aggregate endpoints use the
  organization-wide role check added to their controller methods.
- Finance reports require `finance.account.manage`. Branch-scoped finance
  roles must select an accessible branch; its ID is sent in `X-Branch-ID` and
  the controller resolves/validates that scope. Organization-wide finance
  roles can choose all accessible branches or a branch. The controller may
  return HTTP 501 when financial branch ownership is unsupported. No
  client-side total or balance is computed.
- Branch summaries require `network.overview` and display only the
  `/branches/overview` response. The aggregate totals are server-calculated;
  branch table rows are not summed again.
- Follow-up list and analytics require `members.followups.view`. Branch
  context is sent for branch-scoped users. The backend checks campaign
  ownership and branch access for analytics. `/members/followUpExecutions`
  is never requested.
- Communication usage has no role-specific server permission. The report UI
  limits it to `super_admin` and `pastor`, but backend role enforcement remains
  an outstanding gap. The usage endpoint is tenant-authenticated and returns
  aggregate/channel data.
- The report controllers authenticate through `RouteProtecion()` but do not
  call `requireActiveSubscription()`; no report-specific subscription
  restriction was found. This documents the inspected behavior and does not
  imply that production subscription behavior was live-verified.
- Attendance rate is displayed exactly as returned: present records divided
  by stored attendance statuses. It is not a rate against expected attendance.
- Event totals are classified by date and do not distinguish canceled event
  status. Event attendance aggregates are grouped by attendance session.
- No local aggregation of server summary/balance values, demographic
  inference, period comparison, or attendance denominator estimate is
  performed.

## Export capabilities

The UI creates quoted CSV files from authorized data already displayed. CSV
cells are escaped and text beginning with spreadsheet formula characters is
neutralized. Member exports contain aggregate counts/trends only; attendance
exports contain aggregate report values; finance exports contain server
totals, category totals, current account balances, and the exact-decimal
monthly trend; branch exports contain the accessible branch overview;
engagement exports contain aggregate analytics. No PDF export or backend
export endpoint is used. CSVs do not claim to include all members, all
transactions, or records omitted/capped by an API.

## Backend gaps and proposed changes

- `GET /reports/export` should be corrected before any UI uses it: implement
  branch/date/filter-aware, permission-checked exports; remove unnecessary
  member PII from default exports; and align attendance export output with
  actual report model fields.
- Add branch/date filters to membership/event reports and branch ownership to
  attendance records before offering branch comparisons.
- The event report lacks cancellation/status counts, arbitrary period
  filters, and expected-attendee denominators.
- Member reporting lacks age/gender data and does not provide complete
  demographic groups. None are inferred by the UI.
- Communication usage needs role-specific authorization and optionally a
  verified branch scope if branch-level usage analytics are required.
- There is no notification analytics endpoint, so notification activity is
  omitted.
- The standalone follow-up execution-history endpoint still lacks a branch
  access check. It is excluded from all Phase 10 requests; fix and test that
  backend authorization before any future use.
- Branch-scoped finance account listing remains unsupported (HTTP 501); the
  report UI avoids calling it for branch-scoped roles.

## Files created and modified

Created:

- `src/features/reports/reports-api.ts`
- `src/features/reports/reports-api.test.ts`
- `src/features/reports/use-reports.ts`
- `src/features/reports/ReportsPage.tsx`
- `src/features/reports/ReportsPage.test.tsx`
- `docs/development/PHASE_10_BACKEND_CHANGES.md`

Modified:

- `src/app/router.tsx`
- `src/layouts/TenantLayout.tsx`
- `src/styles/global.css`
- `src/features/dashboard/dashboard-api.ts`
- `src/features/dashboard/dashboard-api.test.ts`
- `src/features/dashboard/DashboardPage.test.tsx`
- `src/features/finance/finance-api.ts`
- `src/features/finance/finance-api.test.ts`
- `src/features/engagement/engagement-api.ts`
- `src/features/engagement/engagement-api.test.ts`
- `docs/development/PHASE_10_REPORTS_AND_ANALYTICS.md`
- `gatherly_api/app/controllers/Reports.php`

No authentication files, database schema, or migrations were changed.

## Validation and live API verification

- Targeted reports tests (`npx vitest run src/features/reports`): 2 files,
  15 tests passed.
- Full frontend suite (`npm test`): 30 files, 146 tests passed.
- TypeScript (`npm run typecheck`): passed.
- ESLint/Oxlint (`npm run lint`): passed with three warnings in unchanged
  `src/shared/theme/ThemeProvider.tsx` and `src/shared/auth/AuthProviders.tsx`
  (`react(only-export-components)`). No Phase 10 lint warnings remain.
- Production build (`npm run build`): passed. Vite reports the main
  minified chunk is 837.77 kB (235.79 kB gzip), above its 500 kB advisory
  threshold. A prior build baseline was unavailable, so whether this warning
  predates the phase cannot be established.
- PHP syntax validation (`C:\xampp\php\php.exe -l app\controllers\Reports.php`):
  passed. No backend test runner was run.
- Safe unauthenticated production `GET /api/reports/members` returned HTTP
  401. The response body was discarded. No authenticated report integration
  was verified because tenant credentials were unavailable.
- No production writes, communication triggers, deployment, or migration
  occurred. Local backend controller edits are not live.

Outstanding issues include the unauthenticated production-verification
limitation, the lack of backend automated test results, the advisory
bundle-size warning, and the backend gaps documented above.
