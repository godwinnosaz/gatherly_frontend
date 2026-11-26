# Phase 3: Organization Structure

## Status

The organization structure frontend is implemented against the inspected local
PHP controller contract and configured to use the deployed Gatherly API through
the centralized Axios client. Authenticated live operations have not been
verified. No production records were created or changed.

Phase 2 remains open pending final backend validation, deployment, and an
authenticated onboarding verification. Phase 4 has not started.

## Implemented

- Added tenant navigation and `/app/structure` sections for Overview, Branches,
  Regions, Departments, and Leadership.
- Overview loads branches, regions, and departments from the API, displays
  returned counts, and groups returned branches by region. It does not substitute
  sample records or statistics when access or data is unavailable.
- Branches support API-backed listing, detail retrieval, create, edit, region
  association, deactivate, and reactivate actions where the caller's role and
  backend behavior allow them. Deactivation is presented as a reversible status
  change, not physical deletion.
- Regions support listing, details, create, edit, archive, branch association,
  and branch removal. Archive confirmation explains that branches become
  unassigned.
- Departments support listing, create, edit, existing-member leadership
  selection, status updates, and soft deactivation. Duplicate names are checked
  in the client and rejected by the local backend controller.
- Leadership displays department leaders, branch user assignments, and regional
  supervisors. Region assignments submit only a linked tenant `user_id` returned
  with an existing member; the frontend does not send member IDs or emails to
  the endpoint that may provision accounts.
- Mutations use React Query invalidation, loading locks, visible API errors, and
  confirmation for deactivation/removal/archive actions. Tenant scope and session
  expiry handling use the existing Axios client and auth provider.
- Role-aware controls reflect the inspected local authorization rules; the API
  remains authoritative and no client-side authorization bypass was added.
- Added responsive layouts using existing theme variables, shared controls,
  current Gatherly logo, and light/dark theme tokens.
- Restored the existing `AuthPage` implementation from its commented-out source
  after it was found to break authentication routes and frontend checks.

The current frontend has no branch-context selector/provider. The structure
pages display that branch scope is determined by the authenticated account and
that no branch override is selected; requests do not fabricate or force a
branch context.

## Local API contract used

All requests use `apiClient`, tenant-scoped headers, and
`https://apiv.gatherly.com.ng/api` as the default base URL.

| Method | Path | Payload / response used |
|---|---|---|
| GET | `/branches?status=all` | Local controller returns an array of tenant-accessible branches; supports status/search/region filters and optional pagination. |
| GET | `/branches/show/{id}` | Returns a tenant-authorized branch record. |
| POST | `/branches` | `{ name, address, location, region_id }`; slug is generated when omitted. Returns the created branch and creator/head information. Requires organization-wide branch access, `branches.manage`, and `branches.create` entitlement. |
| POST | `/branches/update/{id}` | `{ name, slug, address, location, region_id, status }`; updates the authorized branch. |
| POST | `/branches/delete/{id}` | No body; deactivates the branch, does not physically delete it. |
| GET | `/regions` | Returns authorized active regions; requires `regions.view`. |
| GET | `/regions/show/{id}` | Returns region details with its branches and supervisors. |
| POST | `/regions` | `{ name, code, description }`; creates a region. |
| POST | `/regions/update/{id}` | `{ name, code, description }`; updates metadata while preserving the existing status unless explicitly changed. |
| POST | `/regions/delete/{id}` | No body; archives the region and unassigns its branches. |
| POST | `/regions/assign-branches/{id}` | `{ branch_ids: [branchId] }`; associates an existing tenant branch. |
| POST | `/regions/remove-branch/{id}` | `{ branch_id }`; clears the branch's region association. |
| GET | `/departments` | Returns tenant departments. |
| POST | `/departments/create` | `{ name, description, leader_id, status }`; `leader_id` is an existing tenant `member_id`. |
| POST | `/departments/update/{id}` | Same fields as create; updates the department. |
| POST | `/departments/delete/{id}` | No body; marks the department inactive. |
| GET | `/members?status=active&page=1&limit=250` | Returns tenant members; the frontend only uses records with a linked `user_id` for user-based leadership assignment. |
| GET | `/branches/users/{id}` | Returns users assigned to the authorized branch. |
| POST | `/branches/assignUser/{id}` | `{ user_id, scope: "manager" }`; assigns an existing tenant user to the branch. |
| POST | `/branches/removeUser/{id}` | `{ user_id }`; removes that user's branch access. |
| GET | `/regions/supervisors/{id}` | Returns regional supervisors accessible to the caller. |
| POST | `/regions/assign-supervisor/{id}` | `{ user_id, role: "regional_supervisor" }`; assigns an existing linked tenant user. |
| POST | `/regions/revoke-supervisor/{id}` | `{ user_id }`; revokes a regional supervisor assignment. |

These paths and payloads were confirmed in the local controllers and router
behavior, not inferred from frontend documentation. Successful controller
responses use the existing `{ status, message, data }` envelope. Protected
endpoints' deployed authenticated response shape remains unverified.

## Deployed API probe

One unauthenticated, read-only request was made to each of:
`GET /branches`, `GET /regions`, `GET /departments`, and
`GET /members?status=active&page=1&limit=1`.
All returned HTTP 401 with the sanitized body
`{"status":false,"message":"Authorization header missing"}`. DNS and connection
succeeded. Observed TTFB/total times were 2.718 s, 0.969 s, 0.954 s, and
1.453/1.469 s respectively. The API returned JSON, CORS allow-method/header
fields, a request ID, and standard security headers. These responses establish
that unauthenticated requests are rejected; they do not prove the protected
routes exist on the deployed version or verify their authenticated response
contracts. No credentials were available, and no production writes were made.

## Local backend changes

The following local-only corrections are documented in
`PHASE_03_BACKEND_CHANGES.md`:

- Allow authorized organization-wide branch administrators to list inactive
  branches and reactivate an inactive branch through the existing update route.
- Reject duplicate department names on create/update.
- Preserve a region's existing status when an edit omits the optional status
  field.

No schema migration was added or run. PHP syntax checks, backend tests, migration
rehearsal, backend deployment, and production database changes were deferred as
required.

## Validation

- `npm test`: passed, 32 tests across 11 files, including 7 new structure tests.
- `npm run typecheck`: passed.
- `npm run lint`: passed with three existing Fast Refresh warnings in
  `AuthProviders.tsx` and `ThemeProvider.tsx`; no new structure warnings.
- `npm run build`: passed. Vite reports a 556.16 kB minified JavaScript chunk
  (existing build-size warning; 170.20 kB gzip).
- Production read-only probes: four unauthenticated GETs returned 401 as
  described above. No authenticated API mutation, mobile browser session, or
  theme-toggle browser session was available for end-to-end verification.

## Remaining work

1. Obtain an authorized non-production tenant account and verify protected GET
   operations and permitted mutations against the deployed API.
2. Deploy the approved local PHP changes before relying on inactive-branch
   listing/reactivation and server-side department duplicate rejection.
3. During the final stage, run PHP syntax checks, backend tests, authorization
   review, and any required migration rehearsal. No migration was created for
   this phase.
4. Verify the complete Phase 2 onboarding transaction against the deployed API;
   Phase 2 is not marked fully verified.
5. Consider adding an explicit branch-context selector only after its intended
   product behavior and server contract are defined.

Do not begin Phase 4 until Phase 3 has been reviewed and approved.
