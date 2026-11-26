# Phase 19 — Controlled Local Integration

Date: 2026-11-21
Scope: Local runtime preflight, database identity verification, read-only HTTP smoke checks, and database-free backend security tests.

## Environment preflight

- XAMPP PHP CLI: 8.5.12.
- PHP extensions available: PDO, pdo_mysql, mysqli, pdo_sqlite.
- Backend APP_ENV: local.
- Database host classified as local.
- Database identity: gatherly_local.
- Database server: local Windows machine, MariaDB 10.11.16.
- Existing schema contains 53 tables.
- API base responds at http://127.0.0.1:8766/api.

## Read-only HTTP smoke checks

| GET endpoint | Result |
|---|---:|
| /health | HTTP 200 |
| /billing/plans | HTTP 200 |
| /auth/me (no credentials) | HTTP 401 |
| /members (no credentials) | HTTP 401 |
| /platform/admins (no credentials) | HTTP 401 |

The unauthenticated checks confirm the public endpoints respond and protected tenant/platform routes reject requests without credentials. Response bodies and private records were not dumped.

## Backend test scripts executed

- scripts/test_access_control.php — 51 checks passed.
- scripts/test_auth_sessions.php — 22 checks passed.
- scripts/test_recovery_security_fixes.php — 13 checks passed.
- scripts/test_schema_migrations.php — passed; the script explicitly reports that no database connection or migration was executed.

These are isolated/unit/source-level checks. They do not substitute for authenticated API tests against real tenant and branch fixtures.

## Safety decision

The configured database is local and named gatherly_local, but it is not demonstrably a dedicated disposable integration-test database. Its 53 existing tables indicate it may contain the active local development dataset. No users, tenants, branches, events, finance entries, subscription records or other rows were created or modified.

Before write-based integration testing, provision a separate database such as gatherly_integration_test with a dedicated test-only database user and credentials. Apply migrations only to that database, seed synthetic tenants/users/branches, run tests, then tear down only that disposable database. Never point this workflow at production or the shared gatherly_local database.

## Recovery/source-control state

- Git repository exists on branch main.
- No commits exist yet.
- Recovered project files remain untracked, including gatherly_api and gatherly_frontend.
- Workspace also contains untracked QA artifacts and PowerShell patch scripts. They require review/classification before staging.
- No staging, commit, reset, clean, stash, migration or deployment was performed.

## Next safe milestone

1. Create or designate a separate disposable integration-test database and test-only credentials.
2. Confirm migrations can be applied to that isolated database and verify schema postconditions.
3. Seed synthetic tenant A and tenant B, branch assignments, and role-specific test users.
4. Test tenant isolation, branch scoping, role/permission denials, expired subscription entitlements and session revocation.
5. Run authenticated read-only API checks with those fixtures; perform mutation tests only against the disposable database.
6. Review and classify all recovered/untracked files before establishing the first Git baseline.

## Safety boundary observed

No production requests were made. No database writes, migrations, user creation, payment initialization, email/SMS dispatch, source-code behavior changes, Git staging/commit, or deployment occurred.