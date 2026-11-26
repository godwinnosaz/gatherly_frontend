# Phase 01 — Authentication

## Status

The local source implementation and frontend are in place, but Phase 01 is **not
accepted as end-to-end complete**. The latest one-request probes to the deployed
API all responded within 3.55 seconds. Fake tenant and platform login attempts
were rejected; both deployed logout paths returned 404. No real tenant or
platform credentials were provided. Earlier reported timeouts could not be
reproduced, and their cause remains unverified because hosting logs are
unavailable. The local PHP runtime is unavailable, so PHP syntax checks,
migration rehearsal, and local backend tests could not be run.

The deployed API does not include the local session migration and changes until
they are deployed. Do not treat local-source success as proof of production
integration.

## Endpoints and contracts

All paths below are relative to `https://apiv.gatherly.com.ng/api`.

| Scope | Method | Endpoint | Purpose |
|---|---|---|---|
| Tenant | POST | `/auth/register` | Create organization and initial administrator |
| Tenant | POST | `/auth/login` | Authenticate a tenant user |
| Tenant | GET | `/auth/me` | Return the authenticated profile, organization, roles, and subscription |
| Tenant | POST | `/auth/logout` | Revoke the current tenant session |
| Platform | POST | `/platform/login` | Authenticate a platform administrator |
| Platform | GET | `/platform/me` | Return authenticated platform profile and permissions |
| Platform | POST | `/platform/logout` | Revoke the current platform session |

Compatibility aliases in the PHP router remain `/auth/platform-login` and
`/auth/platform-me`; the frontend uses `/platform/login` and `/platform/me`.
Registration returns a generic `202` acknowledgement without a session, so both
new and existing email addresses proceed to tenant sign-in. Platform
registration is not exposed.

Requests use JSON. Login and registration requests:

```json
{ "email": "person@example.com", "password": "..." }
```

Tenant registration additionally sends `organization_name`. Login responses use
the standard `{ "status": true, "message": "...", "data": { ... } }` envelope.
Tenant login data contains `access_token`, `user`, `tenant`/`organization`,
`role`, `roles`, and `subscription`. Platform login data contains
`access_token`, `user` (including permissions), `role`, and `permissions`.
Registration returns HTTP 202 with
`{ "next_step": "login" }` and does not issue a session. The response is
identical for new and existing email addresses; email ownership verification
is not implemented.
Logout returns `{ "revoked": true }` only after the session record is revoked.
`GET /auth/me` returns a `user` plus organization and subscription fields;
`GET /platform/me` returns profile and permissions directly in `data`.

The frontend validates the access token and user returned by login, then
requests the matching scope's current-profile endpoint before navigating into
the protected route. For registration it validates the generic acknowledgement
and directs the user to sign in; it does not create an in-memory session.

## Session design

- Tenant and platform authentication use distinct API paths, auth contexts,
  in-memory token stores, JWT `type` and `aud` claims, and authorization checks.
- Tenant JWT audience/type are `gatherly:tenant` / `tenant`; platform claims are
  `gatherly:platform` / `platform`.
- Tenant access tokens expire after two hours; platform access tokens after
  twelve hours. Both carry a random `sid` and `jti`.
- The `sessions` table stores scope, owner identifiers, session ID, SHA-256 hash
  of the JTI, expiry, creation and revocation fields. The JTI itself is never
  stored in the database.
- Protected requests verify signature, expiry, scope/audience, live identity,
  account status and the matching unrevoked, unexpired database session.
- Logout requires an authenticated bearer token. A database failure is not
  reported as successful logout.
- There is no refresh endpoint or refresh cookie in the current backend
  contract. Access tokens stay in memory and are cleared on reload; re-login is
  required. This avoids adding a JavaScript-persisted token workaround.
- The session migration has no conditional foreign keys. The application
  verifies tenant/user membership and platform identity against their
  authoritative tables on every protected request. A cleanup job for expired
  session rows is not yet configured; they cannot authorize after expiry, but
  operational retention still needs a scheduled cleanup policy.

## Verification

| Check | Result |
|---|---|
| Deployed `GET /health` | HTTP 200, API healthy; latest TTFB 3.547s |
| Deployed fake tenant login | HTTP 401, `Invalid credentials`; TTFB 1.234s |
| Deployed fake platform login | HTTP 401, `Invalid platform credentials`; TTFB 1.032s |
| Deployed registration validation POST with `{}` | HTTP 400, missing required fields; TTFB 2.734s |
| Deployed unauthenticated `GET /auth/me` | HTTP 401, authorization required; TTFB 1.703s |
| Deployed unauthenticated `GET /platform/me` | HTTP 401, authorization required; TTFB 1.078s |
| Deployed `POST /auth/logout` | HTTP 404, route not found; TTFB 1.297s |
| Deployed `POST /platform/logout` | HTTP 404, route not found; TTFB 1.000s |
| PHP runtime (`php -v`) | Unavailable in PATH and checked installation locations |
| Frontend automated tests | 16 passed across 7 test files |
| Frontend strict type-check and production build | Passed; auth page is a separate ~121 KB chunk |
| Frontend lint | Exit 0, three existing Fast Refresh warnings |
| Browser checks | Previously verified: tenant registration/login and platform login render; theme toggles; 390px viewport has no horizontal overflow |

The earlier timeout reports are not explained by the latest responsive probes.
The fake-credential responses confirm only that the deployed handlers returned
an invalid-credentials response; they do not prove successful authentication.
The deployed logout 404s show that the local session/logout changes are not
available at those production paths.

## Run locally

From `C:\Users\User\Documents\New folder\gatherly_frontend`:

```powershell
npm install
npm run dev -- --host localhost
```

Keep the API target set to `https://apiv.gatherly.com.ng/api` in
`.env.local` (copy `.env.example` if needed). The deployed CORS allowlist was
verified for `http://localhost:5173` and `http://localhost:5174`, not
`http://127.0.0.1:5173`.

The local backend requires PHP 8.3 and the configured MySQL-compatible database.
After reviewing a backup and rehearsal, apply pending migrations from the
backend root with:

```powershell
php scripts/run_schema_migrations.php
```

Do not run the migration until production backup/rehearsal and deployment
coordination are complete. No migration was executed as part of this phase.

## Remaining acceptance blockers

1. Use authorized test accounts to verify deployed tenant and platform
   login/profile/logout and post-logout token rejection.
2. Deploy and verify migration 021 and the backend authentication changes
   before the frontend calls the new database-backed logout contract.
3. Run PHP syntax and backend integration checks in a PHP 8.3/MySQL environment.
4. Diagnose the earlier timeout reports from hosting/application/database logs.
5. Agree and configure expired-session retention/cleanup.

See [PHASE_01_BLOCKER_RESOLUTION.md](./PHASE_01_BLOCKER_RESOLUTION.md) for the
per-endpoint network timings, migration review, session audit, and deployment
checklist.
