# Gatherly Local Database Reconciliation and Migration Readiness

Updated 2026-11-17. This report supersedes the earlier readiness findings.

## Final status

**Schema and runner source corrections are implemented. The tenant-scoped member-contact change is also implemented in API, frontend, migration 022, and static tests. Do not execute migrations yet.**
The local database was previously verified empty (zero tables and no migration
ledger). No database query or write was made during this implementation.
Before a future migration run, validate the exact SQL against a disposable
MariaDB 10.11.16 database, review the first-platform-owner bootstrap, and
confirm the local backup/recovery procedure. This work did not run migrations,
import the dump, create seeds or administrator accounts, contact production,
or deploy.

The original missing budget/approval schema is now created by migration 008a
before migration 009. Migration 022 adds tenant-scoped unique indexes for
member email and phone, allowing the same contact details in different
organizations while blocking duplicates inside one organization. The runner
checks duplicate data before marking migration 022 as running, so a populated
database with same-tenant duplicates is stopped cleanly for operator review.
The runner also checksums and orders migration history,
records dirty state before DDL, serializes runs, verifies schema postconditions,
and requires explicit operator recovery. Plan updates now preserve customized
and inactive catalogue rows; the final Growth plan's nullable member/email
limits are also preserved by the entitlement service.

An existing database with the old 22-file ledger is **not** automatically
upgradeable by this repaired runner: 008a was inserted before 009, and several
historical migrations were intentionally corrected. The checksum and
execution-order checks will stop such a database. Review its actual schema,
old ledger, plan data, and any dirty state; do not bypass the checks or edit
the ledger manually.

## Scope and baseline

- Reviewed all 22 original migrations, including `001a`, and the complete
  original runner before changes. The migration directory now contains 24
  SQL files: the earlier `008a_required_application_schema.sql` correction and
  the new `022_tenant_scoped_member_contact_uniqueness.sql` migration.
- Compared all 56 `CREATE TABLE` definitions in the reference export
  `C:\Users\User\Downloads\uxxogqnd_gatherly_db.sql` with the full migration
  set and active backend SQL usage. Reference SHA-256:
  `45BBBA861A44A1406B126108B677CAE216CD799324F1D08FD0D4985BE9C12711`.
- The export is a MySQL 8.0.42 historical schema/data dump. Its rows were not
  read or imported. The schema comparison covered columns, types, lengths,
  nullability, defaults, enums, keys, indexes, foreign-key definitions, and
  auto-increment behavior; it is not a data-conversion or restore plan.
- Reviewed backend models, controllers, services, migrations, and API
  documentation for the active table/column contracts.
- XAMPP is `C:\xampp`; PHP CLI is 8.5.12 with `curl`, `PDO`, and `pdo_mysql`;
  MariaDB is 10.11.16. Apache PHP also has `pdo_mysql`; the prior XAMPP check
  found cURL unavailable in Apache SAPI, so CLI extension availability does
  not establish that Apache-hosted external integrations work.
- The database was previously verified to contain zero tables and no
  `schema_migrations` ledger. Do not infer that a populated database is safe
  merely because the local schema is empty.

## Migration execution order

The runner sorts filenames lexically and validates the numeric/letter order.
The new `008a` filename sorts after `008` and before `009`.

| # | Migration | Purpose and dependency notes |
|---:|---|---|
| 1 | `001_canonical_foundation.sql` | Tenant/user/branch/member/event/attendance/finance/notification and other core tables. |
| 2 | `001a_normalize_departments_id_lengths.sql` | Alters department IDs created in 001; narrows selected values to 64 characters. |
| 3 | `002_canonical_constraints.sql` | Adds core uniqueness and foreign keys after 001. Several relationships use `ON DELETE CASCADE`. |
| 4 | `003_sms_messages.sql` | SMS message storage references tenants, branches, and users. |
| 5 | `004_tenant_sms_gateways.sql` | Tenant-owned SMS gateway configuration; requires tenants. |
| 6 | `005_follow_up_campaigns.sql` | Campaign, step, audience, and execution tables; parent tables precede dependent tables. |
| 7 | `006_follow_up_trigger_config.sql` | Adds JSON trigger configuration to the 005 campaign table. |
| 8 | `007_sms_delivery_and_analytics.sql` | Alters SMS/follow-up enums and adds delivery/webhook data; multiple DDL statements can partially commit. |
| 9 | `008_follow_up_optimizations.sql` | Adds follow-up indexes after 005. |
| 10 | `008a_required_application_schema.sql` | Creates eight active legacy tables missing from the old sequence, adds `events.branch_id`, and corrects notification widths. |
| 11 | `009_performance_composite_indexes.sql` | Adds performance indexes, including the verified budget-request workflow index; requires 008a. |
| 12 | `010_network_fellowship_branch_invitations.sql` | Extends invitation role values and adds branch support. |
| 13 | `011_subscription_billing_and_vpay.sql` | Creates billing tables and inserts standard initial plan rows only when missing. |
| 14 | `012_update_subscription_pricing_12_percent.sql` | Updates only active standard rows that still match the exact known initial values. |
| 15 | `013_update_subscription_pricing_revised.sql` | Applies the confirmed current standard prices only to exact matching prior defaults. |
| 16 | `014_revised_subscription_plans_and_usage_billing.sql` | Adds plan/communication schema, preserves unknown custom attributes, and conditionally updates known standard catalogue defaults. |
| 17 | `015_regional_hierarchy_and_enterprise_entitlements.sql` | Adds regions, user-region assignments, and enterprise entitlements. |
| 18 | `016_event_media_support.sql` | Adds event media fields to the core events table. |
| 19 | `017_event_guest_registrations.sql` | Adds guest event registrations after events/tenants exist. |
| 20 | `018_finance_receipt_proofs.sql` | Adds receipt metadata to finance records. |
| 21 | `019_platform_identity_and_audit_foundation.sql` | Creates platform users, permission assignments, and audit logs; does not seed an administrator. |
| 22 | `020_bachs_subscription_gateway.sql` | Adds gateway/communication fields and indexes; inserts missing plans and conditionally updates exact standard defaults. |
| 23 | `021_authentication_sessions.sql` | Adds newer database-backed authentication sessions, absent from the historical dump. |
| 24 | `022_tenant_scoped_member_contact_uniqueness.sql` | Adds unique member email/phone indexes per tenant; the runner checks for same-tenant duplicates before recording a dirty run. Cross-tenant contact reuse remains allowed. |

Important execution hazards remain for any populated database: MariaDB DDL
commits independently; narrowing a populated department ID can truncate or
coerce values; enum alterations can coerce unsupported values under a
non-strict SQL mode; and applying cascade foreign keys changes the behavior
of future deletes. A disposable empty-database run is required before
approving the local execution.

## 56-table reconciliation matrix

There are **51 shared table names**, **five dump-only legacy tables**, and
**one migration-only newer table** (`sessions`): 56 reference tables and 52
tables created by the final migration sequence. “Represented” means the
current application schema is covered by the ordered migrations; it does not
claim byte-for-byte equivalence with the older dump.

| Reference table | Reconciliation status |
|---|---|
| `ai_usage_logs` | Legacy table not required by current backend SQL usage found in the reviewed models/controllers/services. |
| `announcements` | Missing originally but required by current code; created in 008a with verified legacy columns, keys, and indexes. |
| `approval_logs` | Missing originally but required by approval workflows; created in 008a. Polymorphic entity IDs intentionally have no invented foreign key. |
| `attendance` | Missing originally but used by current branch overview; created in 008a. Branch scoping now joins tenant-owned `events` because this table has no `branch_id`. |
| `attendance_records` | Correctly represented by canonical migration schema for active attendance/check-in SQL. |
| `attendance_sessions` | Correctly represented by canonical migration schema for current attendance aggregation. |
| `branches` | Correctly represented; canonical public branch IDs and tenant ownership are retained. |
| `branding` | Missing originally but required by current organization-branding SQL; created in 008a. |
| `budget_request_items` | Missing originally but required by Finance item insert/read paths; created in 008a with verified public IDs and indexes. |
| `budget_requests` | Missing originally but required by Finance, reports, and approval workflow; created in 008a before 009. |
| `chats` | Missing originally but required by current tenant-scoped chat SQL; created in 008a. |
| `communication_channel_settings` | Correctly represented by migration 014 for current communication configuration. |
| `communication_usage_records` | Correctly represented by migration 014 for current usage tracking. |
| `custom_enterprise_entitlements` | Correctly represented by migration 015 and current platform entitlement code. |
| `departments` | Correctly represented by canonical migrations; ID widths intentionally normalized to 64 characters. |
| `event_guest_registrations` | Correctly represented by migration 017; newer app feature. |
| `event_registrations` | Correctly represented by canonical migrations; enum/status constraints reflect current API use. |
| `events` | Present in 001; 008a adds the active-code-required nullable `branch_id`, index, and branch FK absent from the dump. |
| `finance_accounts` | Correctly represented by canonical migrations and tenant-scoped finance SQL. |
| `finance_audit_logs` | Legacy table not required by current backend SQL usage found in the reviewed models/controllers/services. |
| `finances` | Correctly represented; migration 018 adds receipt proof fields required by current code. |
| `flows` | Correctly represented by canonical migrations. |
| `follow_up_audiences` | Correctly represented by migration 005 and follow-up service queries. |
| `follow_up_campaigns` | Correctly represented by migrations 005–008 and follow-up APIs. |
| `follow_up_executions` | Correctly represented by migrations 005–008 and follow-up runner. |
| `follow_up_steps` | Correctly represented by migration 005 and follow-up service. |
| `fund_categories` | Correctly represented by canonical finance migrations and current SQL. |
| `import_errors` | Legacy table not required by current backend SQL usage found in the reviewed models/controllers/services. |
| `import_logs` | Legacy table not required by current backend SQL usage found in the reviewed models/controllers/services. |
| `invitations` | Correctly represented; migration 010 extends invitation roles for current workflows. |
| `member_branches` | Correctly represented by canonical tenant/branch membership schema. |
| `member_communication_consents` | Correctly represented by migration 014 and current communications features. |
| `member_departments` | Correctly represented by canonical tenant-scoped membership schema and migration 009 indexes. |
| `members` | Correctly represented; current `pending` status is an intentional newer enum value. |
| `messages` | Missing originally but required by current message SQL; created in 008a. |
| `network_billing_settings` | Correctly represented by migration 011. |
| `network_billing_transitions` | Correctly represented by migration 011. |
| `network_branch_coverage` | Correctly represented by migration 011. |
| `notifications` | Present in 001; 008a widens `title` to 255 and `type` to 100 while retaining the current non-null `general` default. |
| `organization_subscriptions` | Correctly represented by migrations 011/020; new gateway metadata leaves existing gateway unknown (`NULL`) rather than labeling old subscriptions as Bachs. |
| `payment_transactions` | Correctly represented by migrations 011/020; migration 020 adds indexes without rewriting payment rows. |
| `plans` | Legacy table not required by current billing SQL; the application uses `subscription_plans`. |
| `platform_audit_logs` | Correctly represented by migration 019 for newer platform administration. |
| `platform_user_permissions` | Correctly represented by migration 019 for newer platform authorization. |
| `platform_users` | Correctly represented by migration 019; no default administrator is seeded. |
| `regions` | Correctly represented by migration 015 and current region/enterprise features. |
| `sms_delivery_events` | Correctly represented by migration 007 and webhook processing. |
| `sms_messages` | Correctly represented by migrations 003/007 and current SMS workflows. |
| `subscription_plans` | Correctly represented by migrations 011–014/020; custom values are guarded and Growth is unlimited in the final catalogue. |
| `tenant_sms_gateways` | Correctly represented by migration 004 and current tenant-scoped SMS code. |
| `tenants` | Correctly represented by the canonical tenant foundation. |
| `user_branches` | Correctly represented by canonical tenant/branch assignments. |
| `user_regions` | Correctly represented by migration 015. |
| `user_roles` | Correctly represented by the canonical authorization schema. |
| `users` | Correctly represented by the canonical tenant identity schema. |
| `webhook_events` | Correctly represented by migration 011; migration 020 adds a gateway/type index. |
| `sessions` | Newer application table intentionally absent from the old dump; created by migration 021 for authentication-session state. |

Five dump-only tables were not recreated: `ai_usage_logs`,
`finance_audit_logs`, `import_errors`, `import_logs`, and `plans`. They had no
direct SQL usage in the reviewed current backend code; this is not a claim
that future features can never use them.

### Structural differences and corrections

- The eight missing active tables (`announcements`, `approval_logs`,
  `attendance`, `branding`, `budget_requests`, `budget_request_items`,
  `chats`, `messages`) are now in 008a. The budget table/column names,
  workflow enums, defaults, primary/unique/ordinary indexes were checked
  against the dump and Finance/approval SQL. Migration 009's budget composite
  index is retained and is not duplicated in 008a.
- Current event queries require branch ownership, while the dump's `events`
  table lacks `branch_id`. Migration 008a adds the nullable column, tenant
  lookup index, and nullable branch FK (`ON DELETE SET NULL`). The branch
  overview attendance query now joins `attendance.event_id` to a
  tenant-owned event and filters on `events.branch_id`.
- The reference notifications title is 255 characters; migration 001 had
  200. Migration 008a widens it to 255 and widens type to 100. The current
  application default `general` is retained instead of changing runtime
  behavior to the dump's different historical default.
- Canonical migrations intentionally add foreign keys and tenant-leading
  indexes beyond the legacy export. They retain public string identifiers,
  strict current constraints, and the newer `members.status='pending'`.
  Several historical declarations differ in nullability/defaults; the old
  dump is not used as authority over current code.
- The canonical department IDs are 64 characters rather than the dump's
  255-character declarations. This is safe for the empty local baseline, but
  requires data-length validation before applying to populated data.
- Migration 014's new `category` and `additional_branch_limit` fields are
  nullable for existing custom plans. `BillingService` infers the category
  from the key and derives additional branch allowance from the existing
  `branch_limit` when the new field is NULL. Standard plans receive explicit
  values through guarded updates.

## Subscription catalogue and existing-data effects

The confirmed standard catalogue values are Starter ₦3,500/₦36,960,
Growth ₦8,500/₦89,760, and Advanced ₦18,500/₦195,360. They are present in
the backend's authoritative fallback catalogue. Migrations 012–014/020 are
not a blanket upsert anymore:

| Migration | Effect and guard |
|---|---|
| 011 | `INSERT IGNORE` adds initial Starter, Growth, Advanced, and Network rows only when their unique plan keys are absent. Existing same-key values and inactive state are preserved. |
| 012 | Updates only active standard rows that still have the exact 011 monthly/annual price and discount values. Custom keys and changed standard rows are untouched. |
| 013 | Changes standard price points only when an active row still matches the exact previous known price/discount state. Other plan rows are untouched. |
| 014 | Adds `category` and `additional_branch_limit` as nullable fields so existing custom values/branch allowances are not replaced with guessed defaults. It allows `member_limit` to be NULL. Standard rows are revised only when name, active status, description, price, limit, and feature JSON all match known prior defaults. Missing network catalogue rows use `INSERT IGNORE`. The legacy `network` key is renamed/re-entitled only when it exactly matches its known active 011 defaults. |
| 020 | Inserts missing standard rows only. Starter/Growth/Advanced entitlement updates require an exact active prior-default match; they do not reactivate inactive rows or overwrite customized values. Growth intentionally changes from the previous 250-member/limited-email defaults to unlimited members and communication under fair use; its feature text, SQL `NULL` limits, fallback data, and backend enforcement now agree. Existing subscription/payment rows are not rewritten. |

Migration 020's newly introduced fields have baseline defaults for plans that
did not previously have those fields (`email_automated_limit=200`,
`bulk_email_enabled=0`, `is_available_for_checkout=1`). Existing `is_active`
values are not changed; checkout still requires an active plan. Existing
feature JSON, prices, limits, and custom plan keys are preserved. An operator
must review this new-field baseline before applying to a populated catalogue.

Migration 020 adds gateway/cancellation metadata to
`organization_subscriptions`. Existing rows receive a NULL gateway (unknown)
and the non-cancel-at-period-end default; their plan key, status, trial dates,
period dates, and billing history are not rewritten. New application-created
subscriptions explicitly use Bachs. No migration updates payment records.
Plan catalogue changes can nevertheless affect future checkout prices and
effective entitlements for organizations that reference a changed standard
plan; capture and approve a before/after catalogue on a disposable copy
before any populated-database use.

No migration seeds a tenant, tenant admin, platform user, platform owner, or
financial starter data. `platform_users` exists after 019, but there is no
safe first-platform-owner bootstrap established by these migrations. Do not
create one through an unauthenticated endpoint or an unreviewed SQL insert.

## Runner safety and recovery

The hardened implementation is in
[`run_schema_migrations.php`](../../../gatherly_api/scripts/run_schema_migrations.php)
and
[`schema_migrations_lib.php`](../../../gatherly_api/scripts/schema_migrations_lib.php).
It provides:

1. Required database/PDO MySQL configuration checks; `--local-only` requires
   a loopback host and database name `gatherly_local`.
2. Filename validation, lexical sorting, SQL splitting that respects quoted
   strings/comments, and schema/dependency parsing before migration execution.
3. SHA-256 verification of every applied migration and a strict contiguous
   ledger-prefix check; missing, changed, or out-of-order applied files fail.
4. A database-specific MariaDB advisory lock to prevent concurrent runners.
5. Durable `running`/`failed` records in `schema_migration_runs` before each
   migration's first DDL. Each file stops at the first error; later migrations
   do not run.
6. Schema postconditions for created/altered tables, column types,
   nullability, defaults, auto-increment and `ON UPDATE` behavior, ordered
   index columns/uniqueness, and foreign-key columns/targets/delete-update
   rules. MariaDB JSON-as-LONGTEXT is accepted.
7. Explicit `--resolve-dirty=...` recovery with an operator note and
   confirmation phrase. `applied` requires verifying all postconditions;
   `retry` requires the operator to restore the pre-migration state and the
   runner verifies expected objects are absent. The recovery command itself
   does not run migration SQL.

The runner does **not** wrap a migration in a transaction or claim DDL is
atomic. MariaDB DDL can implicitly commit. If a failure or crash leaves a
`running`/`failed` row, normal execution stops; investigate the exact SQL,
checksum, ledger, and schema before an operator-approved recovery. A changed
historical file is never silently accepted. The strict retry check detects
objects already matching expected postconditions; a partially altered object
or ambiguous state requires manual inspection and a reviewed recovery plan.

## MariaDB compatibility and destructive-risk review

- Local MariaDB is 10.11.16. Reviewed migrations use InnoDB, `utf8mb4`,
  supported enums, JSON/`JSON_ARRAY`, `INSERT IGNORE`, and the MariaDB
  `IF NOT EXISTS` column/index DDL used in 020. MariaDB JSON is a text-backed
  alias; the runner accepts this representation. The dump's
  `utf8mb4_0900_ai_ci` collation is MySQL-specific and is not copied.
- Composite index lengths are within the InnoDB 3072-byte limit at the
  declared key widths. No incompatible FK ordering was found in the clean
  migration sequence: core parents precede 002 constraints, follow-up
  parents precede children, and platform users precede permissions.
- SQL scan found no migration `DROP TABLE`, `DROP COLUMN`, `DELETE`, or
  `TRUNCATE`. This does not make the sequence risk-free:
  - 001a narrows four department ID fields and needs a length/data preflight
    on any populated schema.
  - 002 adds `ON DELETE CASCADE` constraints; applying them deletes no rows,
    but future parent deletion can cascade to tenant-owned data.
  - 007 and 010 change ENUM definitions; validate all existing values first.
  - 012–014/020 conditionally change the standard catalogue as detailed above.
- No migration SQL was executed, so MariaDB behavior has not been validated
  by a disposable end-to-end migration run. Static parsing is not equivalent
  to runtime execution.
- Recommended host hardening remains `bind-address=127.0.0.1` in
  `C:\xampp\mysql\bin\my.ini` plus a Windows Firewall rule for port 3306.
  The prior setup inspection found MariaDB listening on all interfaces.
  No bind-address or firewall changes were made here.

## Verification results

| Check | Result |
|---|---|
| Migration filename/order/parser, checksum, dirty-state, configuration, dependency, schema-expectation, and Growth contract tests (`php scripts/test_schema_migrations.php`) | Passed; explicitly reports no DB connection or migration execution. |
| PHP syntax for changed runner, migration library/test, `User.php`, `BillingService.php`, and `EntitlementService.php` | Passed (`php -l`). |
| Authentication-session tests | Passed: 22 checks. |
| Frontend tests | Passed: 34 files, 175 tests, rerun with `--maxWorkers=2` after the default worker pool timed out starting three workers. |
| Frontend TypeScript typecheck | Passed (`npm run typecheck`). |
| Frontend lint | Exit 0; three existing `react(only-export-components)` warnings in `src/shared/theme/ThemeProvider.tsx` and `src/shared/auth/AuthProviders.tsx`. Those shared files were not changed. |
| Frontend production build | Passed; Vite reports the existing 881 kB minified main chunk exceeds its 500 kB advisory threshold. |
| Backend access-control script | Failed two assertions: fellowship-admin tenant-wide branch scope and an exact member-update SQL string assertion. Neither authorization code nor the asserted member-update method was changed for schema reconciliation. |
| Backend recovery-security script | Failed two assertions: its environment check expects `APP_ENV=production` despite the machine-local configuration selecting local mode; its exact report/export permission-count assertion does not match the current Reports controller. No authentication or Reports code was changed. |
| MariaDB execution | Not performed. No migrations, import, seeds, or database writes were run. |

The two backend static-script failures are recorded, not silently waived.
They are outside the database changes and should be investigated separately;
this task intentionally did not modify unrelated authentication/authorization
behavior. The Apache cURL limitation also remains for external integrations.

## Approved future execution procedure

Do not run this command until the disposable MariaDB 10.11.16 test, local
backup, plan-catalogue review, and operator/bootstrap review are complete.
The exact local-only command is:

```powershell
Set-Location 'C:\Users\User\Documents\New folder\gatherly_api'
C:\xampp\php\php.exe scripts\run_schema_migrations.php --local-only
```

For any existing database, first stop and reconcile its recorded migration
checksums/order and actual schema; the new runner is expected to reject the
old 22-migration history rather than guess. Never import the legacy dump,
manually mark a migration applied, automatically retry a dirty run, or point
the runner at production.

## Pre-edit baseline SHA-256 checksums

The following checksums were recorded before changing the original files.
Files changed after baseline are 011–014, 020, and the original runner;
008a and the helper/test files are new.

| Original file | SHA-256 |
|---|---|
| `001_canonical_foundation.sql` | `D31DDD997B5E8651EDF7FD922883E12D88B9542CB112F95849EA7CF97A7799D7` |
| `001a_normalize_departments_id_lengths.sql` | `D8376D46AF52030D3C95BDC3ABA617337108E46768329343E77B8A7CE30339C0` |
| `002_canonical_constraints.sql` | `4037496BD50F11949FB556316703C72D309939B2E0D93245A184987187D7A9D6` |
| `003_sms_messages.sql` | `814B6EDB498100E5E4AD2994FA3AF9592F208203689E8BE0803739BE367BED8A` |
| `004_tenant_sms_gateways.sql` | `E798448041F9A8CA7C04B82E27F5D4C23F06765321DF1EFFA3292B05F157CED8` |
| `005_follow_up_campaigns.sql` | `7A60487676A551BBFD778703FA78B01C729627B3D58144215A2CA59860DD0258` |
| `006_follow_up_trigger_config.sql` | `3531D90584E60B10FC55C16A1B3B5C7DEB32254DEC97B8073867B5E0008A07CE` |
| `007_sms_delivery_and_analytics.sql` | `35C0C510404D02957FB13BBE383F9BD8487557D4C26EC0AF81AEC9F3B8A415DF` |
| `008_follow_up_optimizations.sql` | `97F18FAF693392C06351306362F4829A832FD9D826538500FAD725A0D61ECCAD` |
| `009_performance_composite_indexes.sql` | `2A12361463EF62A4DACEDFABA80049A2F4FAC76F8F36ADF682D21FC76D4FE298` |
| `010_network_fellowship_branch_invitations.sql` | `75A0D74318F692B2A31C969B2B42A1D9E262D5CCC8337744F55C065960E9ABE3` |
| `011_subscription_billing_and_vpay.sql` | `72797B94B52079ABC0D44A1E33F9A1D2991377280349845248F4D9FD070E3220` |
| `012_update_subscription_pricing_12_percent.sql` | `C333079ABB2D9A6764FFCB4A63A0C5FC509AFC47BB8798D474914334A3CECEBC` |
| `013_update_subscription_pricing_revised.sql` | `8B5E058DD2B19528D68427A3C2484CD939ACBAE27FB60A6570F06CD4ED41CBA2` |
| `014_revised_subscription_plans_and_usage_billing.sql` | `FE335C003BA0CCDFB83A51FF05FE4DB9AD1DCBAA8BEA828AE1B71F9A5C6F5046` |
| `015_regional_hierarchy_and_enterprise_entitlements.sql` | `8648C97C7B88124D11DE711564DA893B8A7B698568DB15A451A8E6E370A9834B` |
| `016_event_media_support.sql` | `4996922D3353E71A3D534A1F71DDD110DE7AAC35FAACC69BA4C20F192B7F45F2` |
| `017_event_guest_registrations.sql` | `B3C3A540F4D87E1207942C459F7624901DB2400003764FFE74B0AFE2F0A5585D` |
| `018_finance_receipt_proofs.sql` | `6E9A3889DF6E5B7768666A01894E7EF0D869F556E772CFB2FF8E19C3A04FBF27` |
| `019_platform_identity_and_audit_foundation.sql` | `F7BBEEA4796660F65FD5159C07B15D3BADE127853D3A6A5EC7F2801FA3CB4B42` |
| `020_bachs_subscription_gateway.sql` | `A5F24B8A67DF3FEA225625B263BF2A577939FAC9DAD3BDFD51341C2737435E95` |
| `021_authentication_sessions.sql` | `D795795C21D9452D6D13FD1453E3061334044DB95DEEC1A1CC5636BDEEA46D04` |
| `scripts/run_schema_migrations.php` | `D9F04CEB01CFD3E1DD53324CC8FCC78D63A88EC2F2F6002EEF65C79082E81DC5` |
