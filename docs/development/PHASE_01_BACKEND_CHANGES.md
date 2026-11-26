# Phase 01 — Backend Changes

## Audit summary

Reviewed the tenant and platform authentication controllers, core route
resolution, JWT helper, shared controller authentication gates, authorization
helpers, user models, canonical migration conventions, migration runner,
response helper, and frontend route/auth foundation.

The PHP router maps `/api/{controller}/{action}` to public controller methods.
Before this phase, tenant registration/login/profile and platform
login/profile existed. Tenant login and registration issued 24-hour JWTs;
platform login issued a 12-hour JWT with explicit platform audience/type.
Tenant logout wrote a hash of the bearer token to a temporary file, protected
tenant routes consulted that file, and platform routes did not. Logout with no
token could return success. There was no persistent session table or refresh
flow.

## Backend source modifications

| File | Change |
|---|---|
| `app/models/AuthSession.php` | Added database-backed session creation, active-session lookup, and scoped revocation. |
| `app/database/migrations/021_authentication_sessions.sql` | Added the idempotent `sessions` table with tenant/platform scope, hashed JTI, expiry, revocation data and lookup indexes. |
| `app/libraries/Controller.php` | Replaced temporary file revocation with database-session checks for both scopes; added scoped JWT issuance/revocation helpers and issuer, audience, type, and session-claim enforcement. |
| `app/controllers/Auth.php` | Added JSON/email/password validation, minimum 12-character passwords for new registrations/invite acceptance, active-user checks, two-hour tenant sessions for login/invite acceptance, generic registration acknowledgement without auto-login, and authenticated database-backed logout. |
| `app/controllers/Platform.php` | Switched to database-backed platform session issuance and added authenticated `/platform/logout`. |
| `scripts/test_auth_sessions.php` | Added a standalone fake-database test harness for session creation, scope/owner binding, expiry, suspension, revocation, and database failures. Not executed because PHP is unavailable. |

Existing tenant/platform identity tables remain authoritative; no changes were
made to their password columns or permission tables. The migration deliberately
uses nullable scope-specific owner IDs without conditional foreign keys. The
backend resolves the identity in `users` or `platform_users`, verifies tenant
membership/status, and matches the session scope and owner on every protected
request.

New JWTs also carry `iss` equal to normalized `URLROOT`, and both tenant and
platform gates validate it exactly. All deployed backend instances must share
the same URLROOT and JWT signing key. Existing tokens that do not contain the
new session/issuer claims will require reauthentication after deployment.

### Migration/deployment note

Migration 021 is **awaiting deployment** and was not executed. The local
migration runner sorts SQL filenames and records successful files in
`schema_migrations`, but it does not wrap statements and migration-ledger
recording in a transaction and has no built-in down migration. Migration 021 is
one `CREATE TABLE IF NOT EXISTS` statement, so a failed run can be retried after
the underlying database issue is corrected.

Because new protected requests require a matching database session, old tokens
without `sid`/`jti` and a session row will stop being accepted after the new
backend is deployed. Coordinate the deployment and communicate that users may
need to sign in again. Do not claim compatibility with still-deployed old
tokens.

Rollback guidance: roll back the application code first and keep migration 021
and its session data in place; the older code can ignore the table. Do not drop
`sessions` as part of routine rollback. Only remove it after an approved backup,
confirmation that no deployed code uses it, and explicit acceptance that all
sessions created by the new version will be invalidated. No production rollback
was performed.

## Frontend modifications

Added tenant login/registration and independent platform login pages; scoped API
functions for login, registration, current-profile, and logout requests;
in-memory user profile state; sign-out controls in both protected layouts;
response validation, form validation, and loading/error feedback; and route
tests for tenant registration and namespace separation.

| Frontend file | Change |
|---|---|
| `src/app/AuthPageRoute.tsx`, `src/app/router.tsx` | Lazy authentication routes for tenant login/registration and platform login. |
| `src/features/auth/auth-api.ts` | Scope-bound login, register, current-profile and logout requests. |
| `src/features/auth/pages/AuthPage.tsx` | Validated auth forms, loading/error states, and post-login profile fetch. |
| `src/features/auth/auth-api.test.ts`, `src/app/router.test.tsx` | Endpoint/scope contract tests and auth route coverage. |
| `src/shared/auth/AuthProviders.tsx` | Separate in-memory user profile state, cleared with its corresponding token. |
| `src/shared/components/AuthSessionActions.tsx` | Scoped logout UI; retains session on non-401 failure. |
| `src/layouts/TenantLayout.tsx`, `src/layouts/PlatformLayout.tsx` | Add independent sign-out actions. |
| `src/styles/global.css` | Branded auth form styles using existing design tokens. |
| `docs/development/PHASE_01_AUTHENTICATION.md`, `docs/development/PHASE_01_BACKEND_CHANGES.md` | Phase contract, implementation, verification and deployment documentation. |

The frontend only sends a bearer token when a request explicitly declares its
scope. Tenant login uses `/auth/login`, platform login uses `/platform/login`,
and logout paths are `/auth/logout` and `/platform/logout`. The platform token
is never substituted for tenant credentials, or vice versa.

The frontend does not persist access tokens or add a refresh request. Reload
clears the client session and protected routes return to the corresponding
login. API requests continue to target the deployed URL in `.env.example`; no
localhost backend or mocked success response was introduced.

## Tests and unresolved checks

Frontend validations actually executed:

- `npm test`: 16 tests passed across 7 files, including the generic registration
  acknowledgement and no-auto-login behavior.
- `npm run typecheck`: passed.
- `npm run build`: passed; the main bundle is below the Vite warning threshold
  and the auth page is emitted as a separate chunk.
- `npm run lint`: exited 0 with three Fast Refresh warnings in the existing
  auth/theme provider files.
- Browser: tenant sign-in and registration plus platform sign-in rendered;
  empty registration showed field errors; theme toggle worked; at 390px,
  document width matched viewport width.

Backend validation could not be executed:

- PHP was not found in PATH or the checked XAMPP, WAMP, Laragon, tools,
  Program Files, Chocolatey, and user-local PHP locations. No PHP syntax or
  backend test command ran.
- No migration or session/account change was made. A fake invalid platform
  login may have generated a failed-login audit entry; hosting/database logs
  were unavailable to verify this.
- Latest deployed probes returned HTTP 200 for health, HTTP 401 for both fake
  login attempts and unauthenticated profiles, HTTP 400 for empty registration,
  and HTTP 404 for both logout paths. Earlier reported timeouts were not
  reproduced; their root cause remains unresolved.
- Valid-credential integration and post-logout replay checks remain unverified.
- No real account credentials were requested, exposed, or tested.

The phase is not complete until backend PHP 8.3 syntax/integration checks pass,
migration 021 is deployed safely, and tenant plus platform login/profile/logout
and post-logout token rejection pass against the deployed API.
