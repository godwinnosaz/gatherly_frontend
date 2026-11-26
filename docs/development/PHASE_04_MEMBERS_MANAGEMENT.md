# Phase 4: Members Management

## Status

The member-management frontend and local PHP API now implement tenant-scoped
membership contact rules. Protected deployed behavior is not verified:
read-only requests without credentials returned HTTP 401. No production member
records were created or changed, and no database migration was executed.

## Implemented

- Added the authenticated `/app/members` route and tenant navigation entry.
- Added a server-paginated member directory with debounced name/email/phone
  search, status filtering, organization-wide branch filtering, and branch
  context for branch-scoped users. Directory records display branch and
  department names only when the API returns them.
- Added loading, retry, error, empty, and no-branch-access states. Requests use
  React Query and invalidate member/profile queries after mutations.
- Added member profile retrieval with returned contact, membership, branch,
  department, date, and account-link details. No attendance, giving, payment,
  or engagement history is fabricated.
- Added member profile creation and editing using fields supported by the
  inspected persistence methods. Creation does not create a login account;
  role/invitation fields are not submitted.
- Added supported membership status updates, including confirmed archival by
  status change. The destructive physical-delete operation is not exposed.
- Added branch assignment/removal and department association using the existing
  member and branch endpoints. If the member profile is created but a later
  association fails, the UI reports that partial result and does not claim the
  entire workflow succeeded.
- Added responsive table/card layouts and styling using the existing Gatherly
  theme variables and the frontend's light/dark theme architecture.
- No CSV-import flow is presented as functional because the backend has no
  persistent member-import endpoint.

## Local API contract used

Requests use the centralized Axios client with the configured
`https://apiv.gatherly.com.ng/api` default. Tenant authentication is supplied by
the existing interceptor. Branch-scoped requests pass `X-Branch-ID`; a tenant
identifier is not accepted from member-form input.

| Method and path | Request/response contract and handling |
|---|---|
| `GET /members?page=1&limit=25&search=...&status=...` | Optional `search` and `status`; local controller caps `limit` at 250. Response envelope contains `data` (member array) and root-level `pagination` (`page`, `limit`, `total`, `pages`). Search covers first name, last name, email, and phone. `X-Branch-ID` scopes the query where needed. |
| `GET /members/show/{member_id}` | Returns the tenant-authorized member record and profile relationships, including branches and departments where available. The member ID is URL-encoded and the active branch context is sent when applicable. |
| `POST /members` | Sends `first_name`, `last_name`, `email`, `phone`, and optional `date_of_birth`. The controller requires `first_name` and `email`, blocks duplicate email/phone only inside the current tenant, and creates an active member profile when `role` is omitted. The response contains `member` and boolean `cross_tenant_contact_match`; the boolean reveals no other tenant or member details. A cross-tenant match does not block creation. This does not create an authentication account. |
| `PUT /members/update/{member_id}` | Sends only supported profile fields: `first_name`, `last_name`, `email`, `phone`, `date_of_birth`, `status`, and/or `department_id`. A department update replaces the existing member-department association according to the model implementation. |
| `GET /branches?status=active` | Loads tenant-authorized active branches for branch filtering and association choices. |
| `POST /branches/assignMember/{branch_id}` | Sends `{ "member_id": "...", "is_primary": false }`; authorization is checked by the backend (`branches.assign`) and the caller must have access to the branch. |
| `POST /branches/removeMember/{branch_id}` | Sends `{ "member_id": "..." }`; backend checks tenant, branch access, and `branches.assign`. |
| `GET /departments` | Loads tenant departments for the department selector. Department filtering is not supported by the member-list contract. |

Member list/create/update operations are tenant-authenticated. The inspected
authorization map permits `members.create` and `members.update` to
`fellowship_admin` and `super_admin`; the frontend reflects those roles for
editing controls. Branch assignment controls reflect the backend's
`branches.assign` roles (`super_admin`, `fellowship_admin`, and
`fellowship_coordinator`). Server-side authorization and subscription
entitlements remain authoritative.

The local controller also has a physical member-removal operation, but the
frontend intentionally uses the supported `archived` status instead. No
department filter or bulk import endpoint was found. The separate CSV-analysis
capability is not a persistent member-import operation and is not used.

## Deployed API probe

Read-only unauthenticated GET requests were made to:

- `/members?page=1&limit=1`
- `/branches?status=active`
- `/departments`

Each returned HTTP 401 with `{"status":false,"message":"Authorization header missing"}`.
These responses confirm that the service is reachable and rejects missing
credentials; they do not prove the protected endpoints or authenticated
response contracts are present on the deployed version. No credentials were
available. No authenticated operations or production writes were attempted.

## Files changed for this update

Frontend:
- `src/features/members/members-api.ts`
- `src/features/members/MembersPage.tsx`
- `src/features/members/members-api.test.ts`
- `src/features/members/MembersPage.test.tsx`

Backend:
- `app/models/User.php`
- `app/controllers/Members.php`
- `app/database/migrations/022_tenant_scoped_member_contact_uniqueness.sql`
- `scripts/run_schema_migrations.php`
- `scripts/test_schema_migrations.php`
- `scripts/test_access_control.php`
- `scripts/test_recovery_security_fixes.php`
- `API.md`

## Validation

- Full frontend suite: 182 tests across 35 files passed.
- TypeScript project build/typecheck: passed.
- Full Oxlint: passed with three existing Fast Refresh warnings in
  `AuthProviders.tsx` and `ThemeProvider.tsx`; zero errors.
- Vite production build: passed. The main JavaScript chunk is 881.32 kB
  minified (245.60 kB gzip), above the 500 kB advisory threshold.
- PHP syntax checks: passed for the changed model, controller, migration
  runner, and migration test script.
- Backend static migration tests: passed; no database connection or migration
  was executed.
- Authentication session tests: 22 passed.
- Recovery security tests: 13 passed.
- Access-control tests: 51 passed.
- Focused UI/API tests cover server-side search, status and branch filtering,
  pagination, branch-context selection, required-field validation,
  duplicate-submit locking, member creation payload, privacy-safe
  cross-tenant contact notices, profile associations, supported archival,
  API errors, and partial creation when an association request fails.

The frontend test environment verifies behavior but does not replace an
authenticated browser test against the deployed API. Visual validation on
mobile devices and protected live operations remain outstanding.

## Remaining work

- Verify protected list, profile, create/update, status, branch-assignment, and
  department-association operations against an authorized non-production
  organization when credentials are available.
- Confirm authenticated deployed response shapes and route behavior; current
  probes only observed unauthenticated 401 responses.
- Add backend CSV-import support before implementing persistent bulk import.
- Add a server-side department filter if that capability is required.
- Keep Phase 1–3 backend PHP validation, backend tests, migration and
  authorization review, approved deployment, Phase 2 onboarding verification,
  Phase 3 structure verification, and protected live-operation verification
  deferred to the final validation/deployment stage.

Phase 4 member-management source changes are complete at the implementation
and automated-check level. The new migration has not been executed, and
authenticated protected operations remain unverified. Later frontend phases
are documented separately and were not reopened by this member-contact update.


## Tenant-scoped contact rules — 17 November 2026

- The same email address or phone number may appear in independent member records in different tenants. Each tenant retains its own membership ID, status, branches, departments, attendance, contributions, and other records.
- Duplicate email and phone values are blocked within the current tenant. Blank contact values are stored as NULL and do not collide with other blank values.
- The API checks for cross-tenant contact matches using a boolean-only query. It never returns the other tenant name, tenant ID, member identity, or membership history. Creation proceeds and returns `cross_tenant_contact_match: true` when a match exists.
- The frontend displays only a neutral privacy notice when that flag is true.
- Authentication user lookup during member creation is scoped to the current tenant. A matching user or member in another tenant does not block creating this tenant's independent member record.
- Migration `022_tenant_scoped_member_contact_uniqueness.sql` adds unique indexes on `(tenant_id, email)` and `(tenant_id, phone)`. The migration runner checks for same-tenant duplicates before marking the migration as running; it stops without a dirty marker if duplicates need operator review.
- No database connection or migration execution was used to implement or test these source changes.
