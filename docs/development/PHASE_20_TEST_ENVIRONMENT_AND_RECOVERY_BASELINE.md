# Phase 20 — Test Environment and Recovery Baseline

Date: 2026-11-21

## Scope and safety

This phase audited the recovered workspace, Git state, migration tooling, and local database configuration. It did not create or modify a database, execute migrations, run integration write tests, stage files, commit, or deploy.

## Workspace findings

- Repository root: `C:\Users\User\Documents\Gatherly`.
- Git repository exists on branch `main`, but has **zero commits and zero tracked files**. Both API and frontend source trees are currently untracked; there is no verified Git baseline or commit history in this workspace.
- The root previously had no `.gitignore`. Nested ignore files already exclude frontend dependencies/build output and API machine-local config, but the root Git status also surfaced browser QA profiles, screenshots, and one-off PowerShell patch scripts.
- The workspace checkpoint contains earlier recovery notes and describes a prior candidate/source layout that differs from the currently present workspace. Treat it as historical context, not authoritative proof of current files or provenance.
- Three root PowerShell scripts named `billing_branch_patch.ps1`, `billing_fix_source.ps1`, and `billing_frontend_branch_patch.ps1` are one-off patch scripts. They were read for classification only and were **not executed**. They are excluded from a future baseline pending manual review.
- The current root contains browser QA profile directories and screenshot artifacts. These are local QA scratch data, not application source.

## Git hygiene

Created a root `.gitignore` to exclude:
- machine-local environment files and API local configuration;
- frontend installed dependencies and generated build output;
- logs;
- local Chrome QA profiles and temporary screenshots;
- the three one-off billing patch scripts;
- the temporary Phase 20 database-inspection helper.

The ignore rules do not stage, delete, or alter existing files. API migrations and source files remain eligible for deliberate review and inclusion. The nested API/frontend ignore files remain in place.

**No files were staged or committed.** Before the first commit, review all remaining untracked files, confirm secrets and local data are excluded, and create a human-reviewed source manifest. Do not use `git add -A` blindly.

## Migration and database findings

- The API has 24 ordered SQL migration files under `gatherly_api/app/database/migrations/`.
- The canonical migration documentation identifies `scripts/run_schema_migrations.php` as the runner. It validates migration naming/order and checksums, uses a MariaDB advisory lock, records durable running/failed state, and verifies schema postconditions.
- MariaDB DDL may implicitly commit. A dirty/failed migration requires operator-led inspection and recovery; do not automatically retry or mark it applied.
- The migration library's `--local-only` guard currently hard-codes `DB_NAME = gatherly_local`. That is unsuitable for an isolated schema named `gatherly_integration_test`; the runner must be reviewed and safely adjusted before using a disposable integration DB.
- The API config points to local `gatherly_local`. A read-only metadata check attempted using the configured least-privilege app account could not inspect the server's `mysql` metadata schema. Consequently, existence/non-existence of `gatherly_integration_test` is **not verified**.
- No database was created, no schema was altered, and no migrations were executed. The existing `gatherly_local` database remains off-limits for write tests.

## Gate before isolated integration tests

1. Obtain explicit approval to provision a new local schema and dedicated test-only DB account.
2. Verify the schema name is absent using an administrative local MariaDB account, without exposing credentials.
3. Review and adapt the runner's local-only target allowlist so it accepts only the dedicated test schema (and never `gatherly_local` or production).
4. Confirm migration ordering, baseline assumptions, and migration checksums; use only the dedicated test DB.
5. Apply migrations and synthetic seed data only in that disposable schema; record results and tear down only that explicitly disposable schema after approval.

## Git recovery baseline gate

1. Review the root `.gitignore` and all remaining untracked files.
2. Inspect source provenance and compare recovered API/frontend source against archived/recovery notes where available.
3. Confirm no real secrets, local uploads, generated output, dependency caches, or user data enter the first commit.
4. Present a manifest and proposed first-commit scope for owner review.
5. Stage and commit only after explicit approval.

## Result

Phase 20 workspace inspection and ignore-rule setup are complete. The isolated test database is **not provisioned**, migration execution is **not authorized/performed**, and a Git recovery baseline is **not committed**. The next required authorization is approval to provision the dedicated local test schema/account; Git staging/commit requires separate approval.

## Provisioning update — authorized local integration-test environment

Authorization received to create only the dedicated local test schema and restricted test account.

- Created `gatherly_integration_test` on the local MariaDB 10.11.16 instance using utf8mb4.
- Created `gatherly_integration_test_app`@ `127.0.0.1` with privileges scoped to `gatherly_integration_test.*` only. The account has no global schema privileges beyond MariaDB's normal USAGE entry and no grant option.
- Generated a unique random credential and stored it only in the ignored machine-local file `gatherly_api/app/config/integration_test.local.php`. Credential contents were not displayed or added to source control.
- Verified the dedicated account connects to the exact target schema. The schema currently contains zero tables.
- Added the exact config path to the root `.gitignore`.

## Migration runner isolation

Updated:
- `gatherly_api/scripts/run_schema_migrations.php`
- `gatherly_api/scripts/schema_migrations_lib.php`
- `gatherly_api/scripts/test_schema_migrations.php`

The runner now supports an explicit `--integration-test` mode. This mode loads only the dedicated ignored config and validates all of the following before connecting:
- loopback host;
- exact database name `gatherly_integration_test`;
- exact dedicated username `gatherly_integration_test_app`;
- MariaDB port 3306;
- `APP_ENV=local`.

The existing `--local-only` behavior remains unchanged and still permits only `gatherly_local`. The two modes cannot be combined. Added regression checks that accept the exact dedicated target and reject `gatherly_local`.

## Verification after provisioning

- PHP lint passed for the migration library, migration runner, and migration test script.
- Schema migration unit/static tests passed; these tests explicitly do not connect to or migrate a database.
- Access-control tests: 51 passed.
- Authentication-session tests: 22 passed.
- Recovery-security tests: 13 passed.
- Test account connection verified; target schema table count is currently zero.
- Migration runner help lists the new explicit mode.

## Still not performed

No schema migrations, seed inserts, destructive tests, production calls, or changes to `gatherly_local` were performed. The user's authorization covered provisioning the database and test account; applying the 25 migration files is a separate, higher-impact operation and remains pending explicit approval after reviewing the migration plan. Git files remain unstaged and no commit or deployment was made.

## Migration execution and recovery — completed

The user instructed continuation after authorizing the dedicated database provisioning. The migration runner was invoked only with `--integration-test`.

- Migrations 001 through 013 applied and verified.
- Migration 014 executed its SQL, but its postcondition verifier rejected the MariaDB ENUM definition for `subscription_plans.category`. The runner marked it dirty and stopped; it did not retry.
- Inspection confirmed that the SQL effects were present: the category column was `enum('individual','network')`, the nullable member/branch-limit columns existed, all three communication tables were present, and the expected seven subscription catalogue rows existed. Tenants and members remained empty.
- Root cause: the schema verifier's column-type parser treated ENUM as a bare type token, and its dynamic-DDL expectation represented the expected type as `ENUM`. This was a verifier/parser defect, not a failed SQL statement.
- Fixed `SchemaMigrationTools::compatibleColumnType()` to recognize MariaDB ENUM/SET actual definitions when dynamic DDL can only provide the type family. Added regression coverage for both concrete ENUM definitions and the dynamic-DDL ENUM-family case.
- PHP lint and schema migration unit tests passed after the verifier correction.
- Re-ran migration 014's complete schema postcondition check successfully and audited its expected catalogue/table effects.
- Used the runner's explicit operator recovery flow to mark migration 014 `resolved_applied`, with a recovery note. That recovery command executed no migration SQL.
- Re-ran the migration runner in `--integration-test` mode. Migrations 015 through 023 applied and verified. The runner reported `Migration run complete.`

## Final isolated database verification

- Connected database identity: `gatherly_integration_test`.
- Base table count: 55.
- Migration ledger count: 25.
- Applied/resolved-applied migration runs: 25.
- Unresolved (running/failed) migration runs: 0.
- Tenants: 0; members: 0; branches: 0.
- No synthetic production-like organization/user data was seeded.

## Backend verification after migrations

- Access-control checks: 51 passed.
- Authentication-session checks: 22 passed.
- Recovery-security checks: 13 passed.
- Schema migration unit tests: passed (these remain DB-independent tests).
- Combined backend checks passed.

## Safety and source-control status

- Only the dedicated test database was the target of migration execution.
- `gatherly_local` was not used as a migration target; production was not contacted.
- No real emails, SMS, WhatsApp messages, payments, or external webhooks were dispatched.
- No Git staging, commit, reset, clean, stash, or deployment was performed.
- The dedicated local credential config remains ignored by Git.

## Post-Phase-20 migration update — 23 November 2026

After Phase 21 work, the dedicated `gatherly_integration_test` database was advanced from migration 023 through migrations 024 and 025 using `--integration-test`. The first 024 attempt stopped at the first SQL statement because the migration contained a UTF-8 BOM. Read-only inspection verified no 024 effects had been applied. The SQL splitter was fixed to strip a UTF-8 BOM, a regression test was added, and the dirty run was operator-resolved as retry only after confirming the pre-024 schema was intact. The runner then applied and verified migrations 024 and 025.

Current dedicated integration database verification:
- 27 applied migration ledger entries.
- 56 base tables.
- 0 unresolved running/failed migration runs.
- Two existing Gatherly Visual QA tenant fixtures, one member and two events remain in the database. They were not changed or deleted.
- No temporary `test_*` fixture records from branch-detachment tests remain.

The local developer database `gatherly_local` also received migrations 024 and 025 during Phase 21 local development. Production was not accessed or changed. Future destructive/integration testing should continue to use the dedicated `gatherly_integration_test` schema.
