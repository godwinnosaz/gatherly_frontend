# Phase 6: Events and Attendance

## Status

The tenant frontend now has API-backed event management and attendance
workflows. Requests use the existing Axios client, tenant authentication
interceptor, and TanStack Query. Safe live reads returned HTTP 401 because no
authorized credentials were available; authenticated operations against the
deployed API remain unverified. No backend files were changed and no
production records were created or modified.

## Implemented

- Added an event directory with server pagination, refresh, event details,
  create/edit forms, status updates, and confirmation before cancellation.
- Added event check-in lists and member search/check-in actions for roles
  allowed by the frontend role map. Already checked-in members cannot be
  submitted again; duplicate responses from the API are shown as errors.
- Added tenant-wide attendance session listing and pagination, session
  details, present/absent/excused summaries, member search, status marking, and
  updates to existing member records.
- Added event-linked attendance session creation and navigation between an
  event and its attendance session.
- Kept event check-ins separate from attendance-session records; the backend
  stores and exposes them through different operations.
- Added role-aware actions, 401/403 and request error handling, retry actions,
  loading and empty states, duplicate-submit protection, and query
  invalidation after successful mutations.
- Keeps session creation available when optional event choices fail to load;
  the endpoint failure remains visible with a retry action, and an unlinked
  session can still be created.
- Added responsive event and attendance styling using existing Gatherly
  components and theme tokens. No event search, event filters, branch filters,
  or department filters are shown where the backend does not support them.
- Reused the shared event-creation service in the dashboard and refreshes
  event-related query data after dashboard event creation.

## Local backend endpoints and contracts inspected

The frontend API base remains
`https://apiv.gatherly.com.ng/api`; all operations use tenant-scoped headers
through the centralized client. The contracts below were inspected in the
local backend. The protected deployed contracts could not be authenticated in
this phase.

| Method and path | Verified local request/response behavior and restrictions |
|---|---|
| `GET /events?page={page}&limit={limit}` | Returns a tenant event array and top-level pagination metadata (`page`, `limit`, `total`, `pages`). The backend orders events by date and has no event search, status filter, branch filter, or department filter. |
| `GET /events/show/{event_id}` | Returns one event belonging to the authenticated tenant. |
| `POST /events` | Accepts `title`, `event_date`, `type`, `location`, and `description`; title and date are required. The server assigns tenant, user, and `scheduled` status. Requires `events.create` and an active subscription. |
| `PUT /events/update/{event_id}` | Updates supported event fields, including `status` (`scheduled`, `ongoing`, `completed`, or `cancelled`). Requires `events.create` and an active subscription. No delete endpoint was found; cancellation is a status update. |
| `GET /events/attendance/{event_id}` | Returns checked-in attendees for the tenant event. This is the event check-in record set, not the attendance-session record set. Requires `events.checkin`. |
| `POST /events/checkIn` | Accepts `{ event_id, member_id }`; the event controller records a check-in. Requires `events.checkin`; duplicate check-ins are rejected by the backend. |
| `GET /attendance?page={page}&limit={limit}` | Returns tenant attendance sessions and top-level pagination metadata. The combined backend access guard limits session access to tenant-wide `super_admin` and `pastor` roles; no branch or department filter is supported. |
| `GET /attendance/session/{session_id}` | Returns `{ session, records }` for a tenant session. Record statuses are `present`, `absent`, and `excused`. |
| `POST /attendance/createSession` | Requires `title`, `session_date`, and `type`; accepts an optional tenant event ID. Requires the attendance access guard, `attendance.create`, and an active subscription. |
| `POST /attendance/mark` | Accepts `{ session_id, records: [{ member_id, status }] }`, with `present`, `absent`, or `excused`. The backend upserts by session/member, so submitting an existing member record updates its status. Requires the attendance access guard, `attendance.mark`, and an active subscription. |
| `GET /members?page={page}&limit={limit}&search={term}` | Reuses the existing tenant member-directory service for event check-in and session attendance selection. Search is server-side; the UI requests bounded result pages and does not fabricate members. |

Attendance check-ins and session marks are separate tables and API operations.
The frontend therefore does not imply that one record type updates the other.
No backend route for deleting an event, removing an attendance record, or
assigning an attendance session to a branch or department was found.

## Frontend files

Created:

- `src/features/events/events-api.ts`
- `src/features/events/events-api.test.ts`
- `src/features/events/EventsPage.tsx`
- `src/features/events/EventsPage.test.tsx`
- `src/features/attendance/attendance-api.ts`
- `src/features/attendance/attendance-api.test.ts`
- `src/features/attendance/AttendancePage.tsx`
- `src/features/attendance/AttendancePage.test.tsx`

Updated:

- `src/app/router.tsx`
- `src/layouts/TenantLayout.tsx`
- `src/styles/global.css`
- `src/features/dashboard/dashboard-api.ts`
- `src/features/dashboard/dashboard-api.test.ts`
- `src/features/dashboard/use-organization-dashboard.ts`

No backend files were changed; no backend-changes report is applicable.

## Validation and live API status

- `npm test`: passed, 76 tests across 19 files (including 19 new focused
  Phase 6 tests).
- `npm run typecheck`: passed.
- `npm run lint`: passed with three existing Fast Refresh warnings in
  `AuthProviders.tsx` and `ThemeProvider.tsx`; no new Phase 6 lint warnings.
- `npm run build`: passed. Vite reports a 684.53 kB minified JavaScript chunk,
  above its existing 500 kB advisory threshold.
- Safe unauthenticated GET probes to event listing, event check-ins, attendance
  sessions, and attendance summary returned HTTP 401. These responses confirm
  missing credentials are rejected; they do not verify authenticated
  production response contracts. No authenticated write was attempted.
- Automated tests validate the frontend request paths, tenant headers,
  payloads, response parsing, rendering, validation, cancellation confirmation,
  status updates, authorization rendering, errors, empty states, and duplicate
  submission handling.

## Remaining work

- Verify protected event and attendance reads and authorized mutations against
  a non-production tenant when credentials are available.
- Perform browser-level visual and responsive verification with authenticated
  data.
- Defer backend PHP validation, backend test execution, migration review,
  authorization review, and deployment to the final validation/deployment
  stage. No local backend change is claimed to be deployed.

Phase 6 is complete at the frontend implementation and automated-check level.
Phase 7 has not been started.
