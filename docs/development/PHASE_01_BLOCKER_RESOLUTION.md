# Phase 01 Authentication Blocker Resolution

**Status: OPEN.** This report does not authorize or describe a deployment.
Migration 021 was not run and no backend changes were deployed. The local
registration-enumeration response fix is also not deployed. Positive
authentication and logout/revocation checks still require owner-authorized
tenant and platform test accounts.

## 1. Deployed API diagnostics

Requests targeted `https://apiv.gatherly.com.ng/api`, used
`Origin: http://localhost:5173`, and used only empty validation data or
synthetic invalid credentials. DNS resolved `apiv.gatherly.com.ng` to
`102.212.247.131` (A record, TTL 14400). TCP and TLS handshakes succeeded.
Timings below are curl measurements in seconds: DNS / TCP connect / TLS /
time-to-first-byte / total.

| Method and URL | HTTP | DNS / connect / TLS / TTFB / total (s) | Response-specific headers (Content-Length; Date) | Request ID | Sanitized response body and interpretation |
|---|---:|---|---|---|---|
| `GET https://apiv.gatherly.com.ng/api/health` | 200 | `1.515 / 1.797 / 2.703 / 3.547 / 3.547` | `146; Mon, 16 Nov 2026 11:08:46 GMT` | `req_b1725865db4262b9` | `{"status":true,"message":"API is healthy","data":{"status":"online","version":"1.0.0"}}`; health handler responded. |
| `POST https://apiv.gatherly.com.ng/api/auth/login` | 401 | `0.125 / 0.344 / 0.828 / 1.234 / 1.234` | `84; Mon, 16 Nov 2026 11:04:21 GMT` | `req_e1b02f14675138a3` | `{"status":false,"message":"Invalid credentials"}`; correctly encoded fake credentials were rejected. |
| `POST https://apiv.gatherly.com.ng/api/auth/register` with `{}` | 400 | `0.015 / 0.625 / 2.047 / 2.734 / 2.734` | `101; Mon, 16 Nov 2026 11:08:49 GMT` | `req_f8e32c5ee14ea827` | `{"status":false,"message":"Missing required registration fields"}`; validation rejected the empty payload. No account data was submitted. |
| `GET https://apiv.gatherly.com.ng/api/auth/me` without Authorization | 401 | `0.516 / 0.750 / 1.407 / 1.703 / 1.703` | `93; Mon, 16 Nov 2026 11:08:51 GMT` | `req_8fce1009d6d4053f` | `{"status":false,"message":"Authorization header missing"}`; unauthenticated tenant profile access was denied. |
| `POST https://apiv.gatherly.com.ng/api/auth/logout` without Authorization | 404 | `<0.001 / 0.375 / 1.047 / 1.297 / 1.297` | `80; Mon, 16 Nov 2026 11:08:52 GMT` | `req_6be4fd474b3ba614` | `{"status":false,"message":"Route not found"}`; the logout route is not present at this deployed path. |
| `POST https://apiv.gatherly.com.ng/api/platform/login` | 401 | `0.063 / 0.297 / 0.766 / 1.032 / 1.032` | `93; Mon, 16 Nov 2026 11:04:22 GMT` | `req_2abd2d38e3a3681f` | `{"status":false,"message":"Invalid platform credentials"}`; correctly encoded fake credentials were rejected. |
| `GET https://apiv.gatherly.com.ng/api/platform/me` without Authorization | 401 | `0.015 / 0.281 / 0.797 / 1.078 / 1.078` | `93; Mon, 16 Nov 2026 11:08:53 GMT` | `req_3979dda2c9f68951` | `{"status":false,"message":"Authorization header missing"}`; unauthenticated platform profile access was denied. |
| `POST https://apiv.gatherly.com.ng/api/platform/logout` without Authorization | 404 | `0.016 / 0.266 / 0.766 / 1.000 / 1.000` | `80; Mon, 16 Nov 2026 11:08:55 GMT` | `req_e81c5a1d2193e398` | `{"status":false,"message":"Route not found"}`; the logout route is not present at this deployed path. |

### Response headers and request handling

All eight responses included `Content-Type: application/json`, a distinct
`X-Request-ID`, `Connection: Keep-Alive`, and `Keep-Alive: timeout=5, max=100`.
The common CORS headers were `Access-Control-Allow-Origin:
http://localhost:5173`, `Access-Control-Allow-Credentials: true`,
`Access-Control-Allow-Methods: GET, POST, OPTIONS, PUT, DELETE`,
`Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With,
X-Branch-Id, X-Request-ID`, `Access-Control-Expose-Headers: Content-Length,
X-JSON, X-Request-ID`, `Access-Control-Max-Age: 86400`, and `Vary: Origin`.
Common security headers were
`Strict-Transport-Security: max-age=31536000; includeSubDomains`,
`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`,
`Referrer-Policy: strict-origin-when-cross-origin`, and
`Permissions-Policy: camera=(), microphone=(), geolocation=()`. Each also
included `alt-svc: h3=":443"; ma=2592000, h3-29=":443"; ma=2592000,
h3-Q050=":443"; ma=2592000, h3-Q046=":443"; ma=2592000,
quic=":443"; ma=2592000; v="43,46"`. `Content-Length`, `Date`, and request ID
varied by response, with per-response values recorded above. CORS did not block
these requests.

The API returned structured status codes and request IDs, which establishes
that the HTTP service/router handled them. Hosting/application/database logs
were not accessible, so it is **not** possible to prove from logs that a
specific PHP controller ran, whether each invalid login reached a database
query, or how long any query took. The 401 login responses indicate the
deployed authentication handlers returned their invalid-credential response;
they do not prove successful authentication or database health under valid
credentials.

The previous report of 30-second timeouts was not reproduced in this pass.
The current observed TTFB ranged from 1.000s to 3.547s. Its original root cause
is unresolved; it should not be attributed to PHP, MySQL, routing, or
authentication without correlated server logs. An earlier shell-based login
probe lost JSON quotes and sent malformed data; those initial login attempts
returned 400 for missing fields. Their individual timing/header values were
not retained in the current diagnostic record. The corrected file-backed JSON
probes above returned 401, so the earlier 400 was a client-command quoting
issue, not evidence of failed credential verification. A prior health sample
had a 1.860s TTFB; the table contains the later, full measurement pass.

Two correctly encoded fake platform-login probes may have created failed-login
audit records: the local platform controller records unsuccessful attempts.
Production logs/database were unavailable to verify whether the deployed
handler did so. The requests used only synthetic `.invalid` email addresses
and fake passwords. No cleanup or deletion was attempted. No further login
probes should be made without an owner-approved test plan.

### Access needed to diagnose the earlier timeout

Request the hosting operator to correlate timestamps and the request IDs above
and provide:

- Web-server access/error logs and rewrite/router configuration for the API
  virtual host.
- PHP-FPM or LSAPI error logs and slow-request logs, including PHP version,
  worker saturation, and configured request timeouts.
- Application logs with the API request IDs and sanitized exception details.
- Database connection/error logs and slow-query logs, with query times and
  connection/resource metrics.
- Confirmation of deployed release/route map and deployment timestamp.

For the historic timeout, correlate the original timestamp, method/path,
source address, and user agent because a timed-out client may not have received
a request ID.

## 2. Local PHP availability and syntax checks

`php` was not in PATH and `where.exe php` found no executable. Checked common
XAMPP (`C:\xampp\php\php.exe`), WAMP, Laragon, standalone/tools, Program Files,
Chocolatey, and user-local installation locations; no PHP executable was
found. Therefore no exact PHP version is available and **no PHP syntax check
was run**.

The following checks remain unexecuted:

```powershell
php -l app/controllers/Auth.php
php -l app/controllers/Platform.php
php -l app/libraries/Controller.php
php -l app/models/AuthSession.php
php -l scripts/test_auth_sessions.php
```

Also run `php -l` on any other PHP files present in the approved backend diff.
Git was not available in PATH in this environment, so a repository diff could
not be used to enumerate changes. No local PHP/database environment was
installed or configured.

## 3. Session implementation audit

| Requirement | Finding |
|---|---|
| Secure identifiers | `sid` is 24 random bytes and `jti` is 32 random bytes from `random_bytes`, hex-encoded. The session table has unique keys for session ID and JTI hash. |
| JTI storage | The DB receives `SHA-256(jti)` only; the raw JTI exists in the signed token, not in the session row. |
| Tenant/platform separation | JWT `type` and `aud` are scope-specific, session rows store a scope, and authentication queries bind scope and owner. Platform tokens are rejected by tenant auth and tenant tokens by platform auth. |
| Owner validation | Tenant claims are resolved against the active user and tenant; platform claims against an active platform user. Session queries match the resolved owner and tenant, plus session ID/JTI hash. |
| Issuer | New tokens carry `iss = rtrim(URLROOT, '/')`; both auth gates compare it exactly with configured `URLROOT`. All deployed instances must use the same issuer configuration. |
| Expiry | JWT expiry is checked and the DB query independently requires `expires_at > NOW()`. Both are derived from the same integer expiry when issued. Token lifetimes are two hours for tenant and twelve hours for platform. |
| Revocation/logout | Protected requests require an unrevoked DB row. Logout updates only the current scope/session/owner/JTI hash and reports success only when exactly one row changed. DB failures fail closed. |
| Account status | Tenant user and suspended-tenant checks, plus platform active-status and role checks, run during protected authentication. |
| Invalid tokens/database failures | Invalid, expired, wrong-scope, wrong-issuer, missing/revoked-session, or database-error paths reject authentication. Session creation failure prevents returning a token. |
| Concurrent requests | A request that already passed session validation may finish while another request revokes that session. Subsequent requests fail; cancelling already-authorized in-flight work is not implemented. |
| Legacy tokens | Tokens without the required issuer/session claims and a session row will be rejected after this local code is deployed. Users will need to sign in again; no compatibility bridge is added. |

The standalone script `scripts/test_auth_sessions.php` contains 22 focused
fake-database checks for tenant/platform creation and verification, scope and
owner binding, expiry, suspension, revocation, invalid sessions, fail-closed
database errors, and identical new/duplicate registration acknowledgements. It
has **not** been executed because PHP is unavailable. It is not a substitute
for MySQL integration tests.

During this review, platform token-validation errors were changed to return a
generic 401 message instead of exposing internal validation reasons. Details
remain in server logs only.

The tenant registration response was also normalized per the selected
generic-acknowledgement behavior: both duplicate and newly created email
addresses receive HTTP 202 with the same `next_step: login` body. Registration
no longer returns a token or automatically signs in the new user. The frontend
validates that acknowledgement and routes to sign-in. These changes are local
only; no email-ownership verification or timing equalization was added.

## 4. Migration 021 review

- The canonical schema uses MySQL/InnoDB and `utf8mb4_general_ci`; the new table
  follows that convention. Existing `attendance_sessions` is a distinct table;
  no existing table named `sessions` was found in the local migration source.
- The migration is one `CREATE TABLE IF NOT EXISTS` statement, with a primary
  key, unique session ID and JTI-hash constraints, scope-specific nullable
  owners, `DATETIME` expiry/revocation fields, and lookup/expiry indexes.
- It deliberately has no conditional foreign keys because tenant and platform
  owners reference different identity tables. Runtime code validates each
  identity against its authoritative table.
- The migration runner sorts files and records successful names/checksums.
  It does not wrap DDL and ledger insertion in one transaction, does not verify
  an existing migration checksum, and has no built-in down migration. Migration
  021 contains one DDL statement, so a partial multi-statement migration is not
  expected; a successful table creation followed by ledger-insert failure may
  leave an unrecorded table, which `IF NOT EXISTS` allows the next run to
  reconcile.
- Migration 021 was **not run**, and production schema/data were not inspected
  or changed. The actual applied-migration state and DB engine/version remain
  unknown.

### Safe deployment/backup checklist

1. Obtain owner approval and take a verified, restorable backup of the
   production database and current application release. Verify restore on an
   isolated staging database.
2. On staging, confirm MySQL/MariaDB version and InnoDB support; inspect
   `schema_migrations`, `SHOW CREATE TABLE sessions`, and index names. Rehearse
   the migration against a copy, including the case where the table exists but
   the migration ledger row does not.
3. Coordinate migration and application deployment. Apply additive migration
   021 before or atomically with code that requires it; deploying the code
   without the table will fail session creation and protected auth closed.
4. Confirm all backend instances share the same `URLROOT`, JWT signing key,
   and release. The issuer check and legacy-session rejection require a
   coordinated cutover; communicate that users must sign in again.
5. After approved deployment, use owner-authorized test accounts to verify both
   login/profile/logout paths, scope isolation, and replay rejection after
   logout. Record request IDs and verify them in server logs.
6. For rollback, revert application code only after assessing sessions created
   by the new release. Keep migration 021 and its data; do not drop the table
   or erase revocation history as routine rollback. There is no approved
   destructive down migration.

## 5. Frontend regression checks

The frontend continues to use `VITE_API_BASE_URL` with the production URL
fallback `https://apiv.gatherly.com.ng/api`. Tenant/platform login, profiles,
and logout use their distinct local contract paths and explicit request scopes.
The API client uses the matching in-memory token store, clears only that scope
on 401, and does not clear a session on 403. No production authentication mock
or localhost API default was added.

Actual checks:

| Command | Result |
|---|---|
| `npm test` | Passed: 16 tests across 7 files, including generic registration acknowledgement and no-auto-login behavior. |
| `npm run typecheck` | Passed (`tsc -b`). |
| `npm run lint` | Exit 0; three existing Fast Refresh warnings in theme/auth provider files. |
| `npm run build` | Passed; Vite 8.3.8 transformed 2,320 modules and produced the production bundle. |

These are frontend unit/contract checks, not successful end-to-end API
authentication. Live registration, valid login, profile retrieval with a real
token, logout, and revoked-token replay remain unverified. Passwords and tokens
remain in memory only; reload requires signing in again.

## 6. Files changed in blocker resolution

Backend:

- `app/libraries/Controller.php` — issuer validation and non-revealing platform
  authentication errors.
- `app/models/AuthSession.php` — session scope, identity, JTI-hash, and expiry
  input guards.
- `app/controllers/Auth.php` — generic registration acknowledgement and
  registration without immediate token issuance.
- `scripts/test_auth_sessions.php` — fake-database auth-session and
  registration-response checks; not run.

Frontend:

- `src/features/auth/auth-api.ts` — validate the generic registration response.
- `src/features/auth/pages/AuthPage.tsx` and
  `src/features/auth/pages/AuthPage.test.tsx` — redirect to sign-in after
  registration and test that no session is created.
- `src/features/auth/auth-api.test.ts` — test registration acknowledgement
  wiring.
- `src/shared/api/api-client.test.ts` — verify 401 clears only its auth scope
  and 403 does not clear a session.
- `src/styles/global.css` — style the registration acknowledgement with
  existing theme tokens.

Documentation:

- `docs/development/PHASE_01_AUTHENTICATION.md`
- `docs/development/PHASE_01_BACKEND_CHANGES.md`
- `docs/development/PHASE_01_BLOCKER_RESOLUTION.md`

No dependency manifests changed. No deployment, migration, production
credential use, or authorized-account test occurred.

## 7. Remaining blockers and security finding

1. Obtain hosting/application/PHP/database logs to diagnose the earlier
   timeouts.
2. Run PHP syntax checks and the standalone test under the project's supported
   PHP version; run DB integration tests on an isolated test database.
3. Rehearse and deploy migration 021 and local backend changes only after
   backup, restore verification, and owner approval.
4. Verify both auth scopes end-to-end against the deployed API, including logout
   and replay rejection, using authorized test accounts.
5. Deploy and verify the local tenant-registration enumeration fix: both new
   and duplicate emails now receive the same generic 202 response, and new
   registration no longer returns an access token. The frontend directs the
   user to sign in. The response body/status are normalized, but registration
   timing is not equalized and email ownership verification is still not
   implemented.
6. Define expired-session retention/cleanup and acceptable behavior for
   requests already in flight during logout.

| # | Severity | File | Lines | Vulnerability | Confidence |
|---|----------|------|-------|---------------|------------|
| 1 | 🟡 MEDIUM | `app/controllers/Auth.php` | 32–34, 53–60 | The original local registration flow distinguished existing from new emails; the local source now returns the same generic 202 acknowledgement and withholds registration tokens. Production behavior has not been tested or updated; timing is not equalized. | 9/10 |
