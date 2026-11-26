# Phase 12: Platform Administration

## Prerequisites and scope

- Phase 10 is present and documented in `PHASE_10_REPORTS_AND_ANALYTICS.md` and `PHASE_10_BACKEND_CHANGES.md`.
- Phase 11 is present and documented in `PHASE_11_SETTINGS_AND_CONFIGURATION.md`.
- The existing React Router, separate tenant/platform auth providers, shared API client, TanStack Query, shared tables/forms/feedback, and Vitest conventions were reused.
- Phase 10 and Phase 11 files were not changed during Phase 12.
- No backend source, schema, or migration files were changed.

Platform administration remains separate from organization workspaces. A tenant administrator's role (including `super_admin`) is not a platform identity or permission.

## Backend identity, authorization, and routing verified

The backend has a dedicated `platform_users` table and platform-only claims. Platform login (`POST /api/platform/login`) accepts email and password, rejects invalid credentials with `401`, rejects inactive/suspended accounts with `403`, and issues a platform token with a 12-hour lifetime. The response includes `access_token` and `token`, plus the platform user and granted permissions.

`GET /api/platform/me` verifies the separate platform token, issuer, audience (`gatherly:platform`), type (`platform`), absence of a tenant claim, active account status, role match, expiration, and active platform session. `POST /api/platform/logout` revokes the current platform session.

`Authorization::platformCan()` recognizes only `platform_owner` and `platform_admin` as platform roles. A `platform_owner` receives all recognized platform permissions; a `platform_admin` receives only explicitly assigned permissions. Customer tenant roles do not receive platform permissions. Platform endpoints use `requirePlatformPermission()` and return `403` for missing permissions.

The shared frontend client selects the platform token store only for requests marked with platform scope. A `401` expires the matching platform session; `403` responses remain errors and are shown in the affected page. Platform query keys include the platform account ID, and protected page data is hidden while identity or privileged queries are being revalidated.

## Verified endpoints and contracts

The backend response envelope is `{ status, message, data }`; errors include an appropriate HTTP status and message.

| Method and route | Permission/access | Request and response | Behavior |
|---|---|---|---|
| `POST /api/platform/login` | Public; separate platform credentials | `email`, `password`; returns a 12-hour platform token and user profile/permissions | Authentication only; no tenant token is accepted. |
| `GET /api/platform/me` | Valid platform token and active session | Returns `platform_user_id`, `email`, `first_name`, `last_name`, `role`, `status`, `permissions` | Used to verify the current platform identity. |
| `POST /api/platform/logout` | Valid platform token | Revokes the current platform session; returns `{ revoked: true }` | Existing session action reused by the platform shell. |
| `GET /api/platform/admins?limit=&offset=` | `platform.admins.read` | Default limit 50/offset 0; limit is clamped to 1–100 and offset to at least 0. Returns an array of platform-user records: identifier, email, first/last name, role, status, timestamps, and permissions. | Offset pages have no total-count metadata. SQL explicitly excludes the password column. No search/filter is implemented. |
| `POST /api/platform/create-admin` | `platform.admins.manage` | `email`, `password`, `first_name`, `last_name`, `role`; password minimum is 12 characters. Role defaults to `platform_admin`; only a `platform_owner` may create another owner. Returns the created account fields without a password. | This is the actual action path through the generic `Core` router, which converts `create-admin` to `createAdmin`. The API catalogue currently documents `POST /api/platform/admins` for creation, but that path resolves to the existing `admins()` action regardless of HTTP verb. This route/documentation mismatch is a backend follow-up. |
| `POST /api/platform/assign-permission` | `platform.admins.manage` | `target_user_id` (or `user_id`) and a recognized `permission`; returns target ID, granted permission, and current permission list. | Rejects self-assignment, grants to platform owners, unknown permissions, and ordinary admins attempting to grant a permission they do not hold. |
| `POST /api/platform/revoke-permission` | `platform.admins.manage` | `target_user_id` (or `user_id`) and `permission`; returns target ID, revoked permission, and current permission list. | Rejects self-revocation. The frontend only offers recognized permissions from the backend permission catalog. The controller does not independently validate the permission value on revoke; server-side validation is recommended. |
| `GET /api/platform/audit-logs?limit=&offset=&actor_id=&action=&target_tenant_id=&outcome=` | `platform.audit.read` | Default limit 50/offset 0; limit is clamped to 1–100. Optional filters are exact-match strings; outcomes are `success`, `denied`, or `failed`. Returns an array of audit records with actor/action/resource/tenant/outcome/timestamp fields and additional database columns. | No total-count metadata. Audit detail JSON is decoded by the service; sensitive-key redaction occurs during logging. |
| `POST /api/billing/setEnterpriseEntitlement` | Platform-token branch requires `platform.entitlements.manage` | `tenant_id`, `custom_additional_branch_limit` (at least 1), optional `custom_member_limit`, optional `notes`; returns the entitlement service result including plan/status and effective limits. | Upserts a custom entitlement; does not initiate a payment. The tenant foreign key rejects unknown tenant IDs. The UI requires explicit confirmation. No platform tenant directory or entitlement-read/list endpoint exists. |

`Core` dispatches controller actions from the URL path and does not consistently enforce HTTP verbs. The UI uses the documented/intended verbs above. The frontend sends these requests with platform scope; it does not send tenant tokens or a branch header.

## Implemented features

- **Platform overview:** displays the verified platform profile, role, status, and effective recognized permissions. It does not show fabricated statistics.
- **Platform account administration:** displays offset-paginated platform accounts, supports account creation, and grants/revokes recognized permissions when the signed-in platform user has the corresponding permissions. The UI excludes self and owner accounts as permission targets, matching backend restrictions.
- **Audit logs:** displays actor, role, action, resource, target tenant, outcome, and the timestamp string exactly as returned. Supports all verified filters and offset pagination. IP address, user-agent, and event details are not presented.
- **Enterprise entitlement action:** supports the existing custom entitlement upsert only for `platform.entitlements.manage`; validates inputs and requires a review/confirmation step before sending the mutation. It shows a concise summary from the actual response.
- **Platform navigation:** links are shown according to the verified platform profile permissions. Direct routes also check profile permissions; backend authorization remains authoritative and `401`/`403` errors are surfaced.
- **Tenant/platform isolation:** the platform route tree is inside the existing `RequirePlatformAuth` guard and uses the independent platform token store. A tenant-only token does not pass the platform route guard.

## Unsupported features and backend gaps

No endpoint/controller action was found for:

- Platform-wide organization/tenant listing, search, details, suspend/reactivate.
- Platform-wide overview statistics or operational reports.
- Platform-wide subscription/billing history or status oversight.
- Platform user browsing beyond internal platform administrators; no tenant-user administration or account-status mutation action exists.
- Platform diagnostics or editable system configuration.
- Reading/listing or revoking a custom enterprise entitlement.

`Authorization::PLATFORM_PERMISSIONS` contains names for overview, organization, billing-read, and diagnostics permissions, but no corresponding platform controller actions were found. Those names are not treated as implemented features.

Further backend follow-up:

1. Align `API.md` and routing for platform-admin creation. The current documented `POST /api/platform/admins` conflicts with `admins()`; the frontend calls the actual `create-admin` controller action path.
2. Validate recognized permission names in `revokePermission()` on the backend, not only in the UI.
3. Make entitlement mutation audit logging fail closed or otherwise guarantee durable audit recording. The controller currently catches audit-write failures after the mutation and continues.
4. Consider an authorized platform tenant directory and entitlement-read endpoint before adding broader organization/subscription oversight.

The enterprise entitlement control accepts a tenant ID but never treats it as proof of authorization: the backend requires the platform permission and the database foreign key verifies the tenant exists. No tenant ID is used for client-side aggregation.

## Security decisions

- Platform identity and tenant identity remain separate; no ordinary tenant role is elevated or reinterpreted as a platform role.
- Requests use the existing scoped API client and dedicated platform token store. No credentials or tokens are hardcoded.
- Privileged data query keys are scoped by platform account ID; data is withheld while profile or list requests are refreshing.
- Platform permissions are derived from the verified `/platform/me` response and the backend's owner/admin semantics. The frontend permission catalog mirrors `Authorization::PLATFORM_PERMISSIONS` only for display and action selection; backend checks remain decisive.
- Platform account creation, permission changes, and entitlement changes require explicit UI confirmation. Password fields are masked, never included in confirmation text, and cleared after successful creation.
- Administrator list data excludes passwords in the backend query. Audit IP, user-agent, and details are not rendered by the frontend.
- Entitlement changes use the separate platform token and are never initiated automatically.
- No production API requests, writes, deployment, or migration were performed.

## Tests

New tests cover:

- Platform-scoped API headers and exact endpoint/payload contracts.
- Profile, administrator, audit, permission-mutation, and entitlement response validation.
- Rejection of tenant roles as platform identities and per-platform-account privileged query-cache separation.
- Valid empty list responses, malformed data, and surfaced forbidden errors.
- Platform profile/module visibility, unauthorized profile failure, forbidden admin list, and audit display.
- Offset pagination and verified audit filtering.
- Duplicate-submission prevention for platform-account creation.
- Confirmation before account creation, permission grant, and enterprise entitlement mutation.
- Tenant-token denial on platform routes.

## Files created and modified

Created:

- `src/features/platform-admin/platform-admin-api.ts`
- `src/features/platform-admin/use-platform-profile.ts`
- `src/features/platform-admin/PlatformOverviewPage.tsx`
- `src/features/platform-admin/PlatformAdminsPage.tsx`
- `src/features/platform-admin/PlatformAuditLogsPage.tsx`
- `src/features/platform-admin/PlatformEntitlementsPage.tsx`
- `src/features/platform-admin/platform-admin-api.test.ts`
- `src/features/platform-admin/PlatformAdministrationPages.test.tsx`
- `docs/development/PHASE_12_PLATFORM_ADMINISTRATION.md`

Modified:

- `src/app/router.tsx`
- `src/app/router.test.tsx`
- `src/layouts/PlatformLayout.tsx`

No backend files, authentication providers, shared auth guards, or completed Phase 10/11 feature files were modified.

## Validation and production verification

- `npm test`: passed, 34 test files and 175 tests.
- `npm run typecheck`: passed.
- `npm run lint`: passed. The only warnings are the three existing Fast Refresh warnings in unchanged `src/shared/auth/AuthProviders.tsx` and `src/shared/theme/ThemeProvider.tsx`; no Phase 12 lint warnings were introduced.
- `npm run build`: passed. Vite emitted its existing advisory for the main bundle exceeding 500 kB; the Phase 12 build output was 881.20 kB minified (245.47 kB gzip). The warning is non-blocking; the bundle increased with the new platform feature.
- Production API verification was not performed. No authenticated production credentials were available or required for this local implementation.
- No production writes, database migrations, or deployments occurred.

## Known limitations

- Platform administrator and audit endpoints provide offset pagination without totals; the UI cannot report total records and offers another page when the current page is full.
- The backend action/documentation route discrepancy for administrator creation remains a required backend follow-up.
- Platform organization browsing, tenant status administration, platform billing read/oversight, operational statistics, diagnostics, and system configuration remain unavailable until secure backend endpoints and permissions are implemented.
