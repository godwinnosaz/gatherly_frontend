# Phase 5: Organization Dashboard

## Status

The authenticated organization workspace now opens to an API-backed dashboard
after onboarding is confirmed. Dashboard requests use the centralized Axios
client, tenant authentication, and TanStack Query. Live authenticated data has
not been verified: safe unauthenticated probes returned HTTP 401. No production
records were created or modified, and no backend files were changed.

## Implemented

- Replaced the completed-organization workspace landing screen with a responsive
  dashboard. The onboarding completion flow now returns to `/app`; the existing
  Foundation page remains available separately.
- Added a welcome header using the authenticated user's name, organization name
  from the existing `/auth/me` profile, and the current date.
- Added API-backed total and active member counts, accessible branch and
  department counts, future-dated event counts, and permission-gated financial
  balance information. Successful zero values are shown as zero; loading,
  request failure, authorization failure, and unavailable scope are distinct.
- Added date-filtered membership growth, status distribution, and
  department-membership summaries from the reports API.
- Added accessible branch membership and region distributions where the
  backend grants `network.overview`. A selected branch filters the displayed
  branch summary; tenant-wide reports without a branch filter are withheld in
  branch-scoped views.
- Added tenant-wide upcoming-event reporting and event details loaded from the
  actual event endpoint. Event status is displayed because the backend's
  future-date report does not exclude other statuses.
- Added a permission-gated event creation quick action using the existing
  `POST /events` contract. The form explains that the endpoint creates
  organization-wide events and does not accept a branch assignment. The server
  still enforces role and subscription requirements.
- Added attendance summaries only for tenant-wide roles authorized by the
  attendance contract. No branch or date filter is presented where the API
  cannot apply one.
- Added finance totals only for roles allowed by `finance.account.manage`.
  Finance errors, including branch-scope or authorization failures, do not hide
  other dashboard data.
- Added independent queries, retry actions, refresh/invalidation, honest empty
  states, and responsive light/dark styling using Gatherly's existing tokens.
- No recent-activity feed is shown because no suitable tenant activity endpoint
  was found. No sample records, statistics, or fallback success values are
  used.

## Local API contract inspected and used

All calls use the configured online API base
`https://apiv.gatherly.com.ng/api`, tenant-scoped headers, and the existing
authentication interceptor. The dashboard does not use a local API default.

| Method and path | Contract, use, and access constraints |
|---|---|
| Existing `GET /auth/me` profile | Already loaded by authentication. The dashboard reads `user.name` and the returned `organization.name`; it does not invent an organization name or make a duplicate profile request. |
| `GET /branches?status=all` | Reuses the organization-structure API service to obtain branches visible to the authenticated user. The dashboard uses this list for branch selection and accessible-branch counts. |
| `GET /departments` | Reuses the organization-structure API service for the tenant department count. Department membership breakdown is not inferred from the list. |
| `GET /members?page=1&limit=1` | Reads the server pagination total for the current tenant/branch scope. `X-Branch-ID` is sent when a branch is selected. |
| `GET /members?page=1&limit=1&status=active` | Reads the active-member total using the same scope and pagination contract. |
| `GET /reports/members?start_date=YYYY-MM-DD&end_date=YYYY-MM-DD` | Returns `total_members`, `active_members`, `inactive_members`, `new_in_range`, `join_trend`, `status_distribution`, and `top_departments`. The dates apply to new-member trend/count only; totals, statuses, and top departments are tenant-wide. The endpoint has no branch filter, so it is only queried in an organization-wide, all-branches view. |
| `GET /branches/overview` | Requires `network.overview`. Returns accessible branch summaries (`member_count`, future event count, attendance count) and regional branch counts. The backend filters the result by accessible branch IDs; the UI further filters the visible list when a branch is selected. |
| `GET /reports/events` | Returns total/upcoming/past counts, up to ten future-dated events, and attendance summaries. It has no branch/date filter and does not filter event statuses; it is only queried in an organization-wide, all-branches view. |
| `GET /events/show/{event_id}` | Loads details for a tenant event selected from the actual report response. |
| `POST /events` | Sends `{ title, event_date, type, location, description }`. The controller requires title/date, assigns tenant/user/status server-side, checks `events.create`, and enforces the active-subscription requirement. The endpoint does not accept a branch assignment. |
| `GET /attendance/summary` | Returns `present`, `absent`, `excused`, `total`, and `attendance_rate`. The controller requires attendance permission and tenant-wide access; it returns HTTP 501 when branch context is requested. The dashboard only calls it for supported tenant-wide roles and sends no branch header. |
| `GET /finance/summary` | Returns `total_income`, `total_expense`, `balance`, account summary, recent transactions, and branch scope. The controller checks `finance.account.manage`; branch context is sent with `X-Branch-ID` when selected. The dashboard displays only aggregate totals and makes no currency assumption. |

The frontend reflects the inspected permission map: finance summaries are
requested only for `super_admin`, `pastor`, `fellowship_admin`, `president`, and
`finance_officer`; branch summaries are requested only for roles permitted by
`network.overview`; attendance summaries are requested only for tenant-wide
roles that pass the attendance checks. Backend role, subscription, tenant, and
branch checks remain authoritative.

### Inspected but intentionally not used

- `GET /reports/summary` combines member/event totals with financial values but
  does not call the finance-specific authorization check in its controller.
  The dashboard instead uses the permission-protected `/finance/summary` and
  member pagination endpoints.
- `GET /reports/departments` includes department finance-account summaries and
  has no explicit finance permission check in the inspected controller. The
  dashboard does not call it; department membership data comes from the
  non-financial membership report where the caller has organization-wide scope.
- `GET /reports/attendance` has date filters but no branch filter in the
  controller. It is not used to show branch-level attendance.

These are local-code observations for final backend authorization review; no
backend correction was made in this phase.

## Missing dashboard capabilities and scope limitations

- No tenant-scoped recent-activity endpoint was found. The inspected audit-log
  route is platform-only (`GET /platform/audit-logs`) and requires
  `platform.audit.read`, so it is not suitable for this tenant dashboard.
- Membership trends and event reports have no branch parameter. They are
  withheld when a branch is selected or for branch-scoped roles rather than
  presented as branch-specific.
- Attendance summaries currently reject branch scope and have no date filter.
- Financial summary has no date-range or currency metadata; values are labeled
  as all-time recorded amounts without a currency symbol.
- Department summary counts are available, but a branch-filtered department
  membership report is not.
- The backend event report includes up to ten future-dated records and does not
  exclude cancelled/other statuses. The dashboard displays the status returned
  by the API rather than silently filtering records.
- No standalone event list/edit frontend module exists. The dashboard supports
  the authorized create action and real event-detail retrieval, but full event
  editing and management remain outside this phase.

## Deployed API probes

Safe, unauthenticated GET requests were made to:

- `/reports/members?start_date=2025-11-16&end_date=2026-11-16`
- `/reports/events`
- `/branches/overview`
- `/attendance/summary`
- `/finance/summary`

All returned HTTP 401 with `{"status":false,"message":"Authorization header missing"}`.
The responses show the API is reachable and rejects missing credentials; they
do not verify the existence or authenticated response shape of protected
operations on the deployed version. No credentials were available, so no
authenticated reads or event writes were attempted.

## Frontend files changed

- `src/features/dashboard/dashboard-api.ts`
- `src/features/dashboard/use-organization-dashboard.ts`
- `src/features/dashboard/DashboardPage.tsx`
- `src/features/dashboard/dashboard-api.test.ts`
- `src/features/dashboard/DashboardPage.test.tsx`
- `src/app/router.tsx`
- `src/features/onboarding/OrganizationOnboardingPage.tsx`
- `src/features/onboarding/OrganizationOnboardingPage.test.tsx`
- `src/layouts/TenantLayout.tsx`
- `src/styles/global.css`

No backend files were modified; no Phase 5 backend-changes report is needed.

## Validation

- `npm test`: passed, 56 tests across 15 files.
- `npm run typecheck`: passed.
- `npm run lint`: passed with three existing Fast Refresh warnings in
  `AuthProviders.tsx` and `ThemeProvider.tsx`.
- `npm run build`: passed. Vite reports a 649.11 kB minified JavaScript chunk
  above its 500 kB advisory threshold.
- New tests cover API paths/payloads, date and branch filtering, authorized
  finance rendering, attendance/events, event details and creation,
  duplicate-submit locking, successful zero values, partial API failures,
  retry behavior, and onboarding redirection to the dashboard.
- Responsive layouts and theme token usage are implemented in CSS. Browser
  verification of authenticated dashboard data and visual behavior remains
  outstanding because no authorized credentials were available.

## Remaining work and carry-forward items

- Verify protected dashboard reads and the event-create workflow against an
  authorized non-production organization when credentials are available.
- Complete PHP validation of local backend changes, backend tests, migration
  rehearsal, authorization review, and approved deployment at the final
  validation/deployment stage.
- Perform authenticated Phase 2 onboarding, Phase 3 structure, and Phase 4
  member-management verification.
- Revisit branch/date reporting, attendance branch scope, currency/date
  metadata, and recent activity if backend support is added.

Phase 5 is complete at the frontend implementation and automated-check level
only. Live authenticated data has not been verified. Phase 6 has not started.
