# Gatherly continuation — 23 November 2026

## Scope

Continued work in the recovered local Gatherly workspace. All code and database work remained local. No production database, live customer data, deployment, or GitHub push was used.

## Implemented

### Subscription and branch model
- Parent plans are Starter (NGN 1,500; one church workspace), Growth (NGN 3,000; one church workspace), and Enterprise (NGN 5,000; unlimited branches).
- Branch plans are Branch Starter (NGN 1,500) and Branch Growth (NGN 3,000). Branches cannot create nested branches.
- Preserved the existing parent-funded versus independently billed branch arrangement.
- Updated migration 024 so plan categories support `branch` and `branch_limit` can be NULL for unlimited Enterprise capacity.
- Updated BillingService plan formatting to preserve NULL as unlimited rather than converting it to zero.
- Updated network allowance calculations and branch billing-mode validation to treat a NULL Enterprise allowance as unlimited.
- Billing UI now hides separate checkout for a branch currently covered by its parent.
- Enterprise downgrades are blocked in the UI while child branches remain attached or their status cannot be verified. Existing branch data is explicitly preserved; no automatic detach or deletion occurs.

### Public events and attendance
- Added API retrieval for public guest registrations and guest check-in.
- Event attendance now shows member check-ins and public guest registrations, including registered/checked-in counts.
- Guest check-in is available only during the existing event check-in window; the backend remains authoritative.

### Communications
- Added manual WhatsApp handoff for authorized communication roles.
- Administrators can select active members, prepare a message, and open individual WhatsApp chats with a prefilled draft.
- No WhatsApp message is sent by Gatherly and no delivery is claimed. Selected recipients reset when the active branch changes.
- Kept SMS sending blocked because the current backend does not enforce saved opt-out/consent records before dispatch.

### Finance
- Added UI tests for attaching a receipt during transaction creation.
- Added UI tests for retrieving and previewing an attached receipt on demand.

### Onboarding tests
- Increased the initial onboarding render wait to avoid a false failure under concurrent full-suite execution.

## Local database

- Confirmed the configured target was `127.0.0.1 / gatherly_local`.
- Applied migration 024 to that local database only.
- Verified five plan rows and the expected categories/prices/limits through the actual PHP BillingService:
  - `starter`: individual, NGN 1,500, no branch allowance.
  - `growth`: individual, NGN 3,000, no branch allowance.
  - `network`: network/Enterprise, NGN 5,000, NULL/unlimited branch allowance.
  - `branch_starter`: branch, NGN 1,500.
  - `branch_growth`: branch, NGN 3,000.
- The pre-existing local database has no `schema_migrations` ledger table. Migration 024 was applied directly with a strict local-host/database guard. Do not run the all-migrations runner against this database until its existing schema history is baselined.
- Canonical schema validation passed.

## Validation

- Frontend TypeScript check: passed.
- Frontend tests: 40 files, 207 tests passed (latest full run on 24 November 2026).
- Frontend lint: 0 errors; 3 existing Fast Refresh warnings remain in `ThemeProvider.tsx` and `AuthProviders.tsx`.
- Frontend production build: passed.
- PHP syntax checks: `app/services/BillingService.php` and `app/controllers/Events.php` passed.
- Local plan catalogue was read back through `BillingService::getPlans()` and returned the expected five plans.

## Remaining / deliberately blocked

- Enterprise branch-to-standalone conversion is implemented. Conversion is blocked until the child tenant has an active administrator of its own; the parent coordinator is never silently promoted or transferred.
- WhatsApp is a manual chat handoff only; no WhatsApp Business API provider is configured.
- Follow-up channel persistence is now wired end-to-end. Draft creation includes explicit Email/SMS selection, SMS execution checks opt-in and gateway availability, and activation/resume require a separate confirmation. SMS recipients without opt-in are skipped by the backend.
- No production migration, production write, deployment, or GitHub push was performed.

## Branch-to-standalone conversion — completed 23 November 2026

Implemented the requested conversion workflow in the recovered local workspace.

### Backend
- Added `BillingService::detachBranchAsOrganization()` and the authenticated `POST /api/billing/detachBranch` endpoint.
- Conversion is permitted only for an attached child of a top-level Enterprise (`network`) tenant, with explicit confirmation and the network billing management permission.
- Rejects self-detachment, non-Enterprise parents, branches not attached to the requesting parent, inactive/suspended tenants, and branches that still have nested child organizations.
- Detaches the existing tenant by setting `parent_tenant_id = NULL`, `branch_billing_mode = 'independent'`, and `billing_owner_tenant_id = tenant_id`. The tenant ID, organization name, slug, and all tenant-scoped records remain unchanged.
- Requires the administrator to select standalone Starter (NGN 1,500/month) or Growth (NGN 3,000/month); the API rejects all other plan keys.
- Requires an active `super_admin`, `pastor`, `fellowship_admin`, or `president` user already belonging to the child tenant. Sets that user as both `tenants.user_id` and `owner_user_id`; does not transfer the parent coordinator.
- Parent-funded branches move to the selected standalone plan in `expired` state and require checkout. A matching active independent subscription retains its valid paid/trial state. A plan mismatch, unknown plan, active subscription with unverifiable paid-through date, or active paid parent-covered period blocks conversion.
- Marks the former network coverage row uncovered rather than deleting it.
- Writes a dedicated `network_branch_detachments` audit record and a billing-mode history entry. No tenant/member/event/finance/attendance records are moved or deleted.
- Migration `025_network_branch_detachment.sql` creates the audit table.

### Frontend
- Added a branch-level **Convert to standalone** action in Network Billing.
- Added a confirmation dialog explaining the data and billing consequences, optional notes, and mandatory acknowledgement.
- On success, refreshes the network, subscription, entitlements, and payment-history queries.
- Detached tenants use the ordinary standalone Starter/Growth catalogue and checkout path; they are no longer treated as child-branch tenants.

### Verification
- Applied migration 025 to `127.0.0.1 / gatherly_local` only; audit table verified.
- Local PHP integration tests passed:
  - Existing paid Branch Growth mapped to standalone Growth at NGN 3,000, retaining active status and paid-through date.
  - Branch with no subscription received expired standalone Starter at NGN 1,500 and requires checkout.
  - Branch with nested child organization was rejected without changing its parent relationship.
  - Member and event records remained present under the same tenant ID; coverage was marked uncovered and audit history was written.
- Frontend: TypeScript check passed; 40 test files / 206 tests passed; lint 0 errors (3 pre-existing Fast Refresh warnings); production build passed.
- Backend: PHP syntax checks for BillingService.php and Billing.php passed; canonical schema validation passed.
- No production database changes, production deployment, or GitHub push.


## Integration database and migration-runner recovery — 23 November 2026

- Extended the dedicated `gatherly_integration_test` schema from migrations 001–023 through migrations 024 and 025 using the protected `--integration-test` migration-runner mode.
- The first attempt stopped at migration 024 because the SQL splitter passed a UTF-8 BOM before the first comment to MariaDB. Inspection confirmed that no 024 schema effects had been applied: `subscription_plans.category` remained the pre-024 ENUM, `branch_limit` remained NOT NULL, the 025 audit table was absent, and migration 024 was not in the applied ledger.
- Corrected `SchemaMigrationTools::splitSqlStatements()` to strip a UTF-8 BOM before parsing and added a regression test. The operator recovery command marked the failed run `resolved_retry` only after confirming the pre-migration schema was intact; the recovery command executed no SQL. The normal runner then applied and verified 024 and 025.
- Migration tooling tests passed. The migration ledger now has 27 applied migrations, 56 base tables, and zero unresolved (running/failed) migration runs.
- Local branch-detachment integration tests passed against the dedicated test database. Temporary `test_*` tenants, members, and events were cleaned up. The database also contains two existing Gatherly Visual QA tenant fixtures, one member, and two events; these were not altered or deleted.
- Updated `gatherly_api/API.md` with the new `POST /api/billing/detachBranch` contract.
- The separate `gatherly_local` developer database had already received migrations 024 and 025 during the earlier local development work. Production remains untouched.

### Billing-state safeguard refinement

A final integration pass distinguished independently billed branches from parent-funded branches:

- If the branch was independently billed and has a valid active paid period or active trial, its standalone Growth/Starter plan keeps that valid status, gateway references, and paid-through dates.
- If the branch was parent-funded, its subscription is converted to the matching standalone Growth/Starter plan but its status is set to `expired`, so parent coverage cannot accidentally grant unpaid standalone access. Existing gateway references and period metadata remain stored for historical audit; the branch must complete its own checkout.
- If no subscription existed, an expired standalone Starter subscription is created and checkout is required.
- Integration tests passed for all three cases, including retaining a legitimate independently paid Growth period and expiring a stale active parent-funded subscription without deleting its history.
- The dedicated integration database was rechecked after fixture cleanup: 27 migration ledger entries, zero dirty runs, and zero temporary `test_*` tenant/member/event rows.

## Superseding implementation update — 24 November 2026

This section supersedes earlier branch-detachment and follow-up activation notes where they differ.

### Enterprise branch conversion hardening
- Added explicit standalone plan selection (starter or growth) to the billing confirmation dialog and API request.
- The backend now requires an active administrator account that already belongs to the child tenant (super_admin, pastor, fellowship_admin, or president). The selected child administrator becomes both tenants.user_id and owner_user_id; the parent coordinator is not moved or silently promoted.
- Parent-funded branches receive the selected standalone plan in expired state and must complete checkout.
- A valid active independent subscription is retained only when the selected standalone plan matches its existing equivalent. Active-plan mismatches are rejected so paid access is not silently changed.
- Conversion rejects unknown subscription plans, active subscriptions without a verifiable paid-through date, and an active paid period on a parent-funded branch. All failures roll back.
- The branch tenant ID and all tenant-scoped data remain unchanged. Parent coverage is marked uncovered; detachment and billing audit records remain.
- Updated gatherly_api/API.md with the new request contract and administrator requirement.

### Service-level regression tests
Added gatherly_api/scripts/test_branch_detachment_service.php, a database-free fake-database test harness. All 19 assertions passed, covering:
- Parent-funded conversion to selected Growth and checkout requirement.
- Administrator ownership assignment and unchanged tenant ID.
- Missing branch administrator rejection with rollback and no tenant mutation.
- Active independent plan mismatch rejection.
- Unknown paid-through date rejection.
- Matching active independent subscription preservation.

### Follow-up campaign channel and activation controls
- Added explicit Email/SMS channel selection to the draft editor and persisted the selected channel through the existing API.
- Added explicit activation/resume controls for draft and paused campaigns.
- Activation opens a confirmation dialog that requires acknowledgement of channel, audience, trigger, and message steps.
- SMS confirmation explains that only members with recorded opt-in are eligible and that an enabled SMS gateway is required. Backend execution continues to skip recipients without opt-in.
- Updated follow-up API tests and gatherly_api/API.md.

### Validation on 24 November
- Frontend TypeScript check: passed.
- Frontend full suite: 40 test files, 207 tests passed.
- Frontend lint: 0 errors; 3 pre-existing Fast Refresh warnings remain in ThemeProvider.tsx and AuthProviders.tsx.
- Frontend production build: passed.
- Backend PHP syntax checks: BillingService.php, Billing.php, and scripts/test_branch_detachment_service.php passed.
- Branch detachment service regression harness: all 19 assertions passed.
- No production database changes, no production deployment, and no GitHub push.

- Verified the local gatherly_local schema contains follow_up_campaigns.channel (enum email/sms) and member_communication_consents (sms/whatsapp, consent_status defaulting to opted_out). No schema migration or database write was needed in this continuation.


## Continuation update — 24 November 2026 (local API recovery and branch administrator invitations)

### Local API startup repair
- Investigated the PHP fatal error referencing the missing `_local_test_router.php`.
- Found two stale PHP built-in server processes on ports 80 and 8765 whose startup command referenced the missing router file. Stopped only those two broken processes.
- Confirmed the frontend development environment is configured for `http://127.0.0.1:8766/api`; that server is running with the existing `public/dev-router.php` and returns a structured API 401 for the new route when called without authentication. This confirms routing is active and the missing-router fatal is gone on the frontend's configured API port.
- Kept the valid local API server on port 8766 running. Port 8765 also now responds through the valid development router. Port 80 is no longer occupied by the broken PHP process.

### Child-tenant administrator invitation
- Added authenticated `POST /api/billing/inviteBranchAdministrator`, restricted by `billing.network.manage` and Enterprise-parent validation.
- The endpoint verifies that the target is an active child tenant of the acting Enterprise organization and refuses to create a duplicate invite if an eligible active administrator already exists.
- Crucially, the invitation is created with the child tenant's own `tenant_id`, role `fellowship_admin`, and no parent-branch ID. Acceptance therefore creates/activates an administrator inside the child tenant; it does not grant parent-tenant access or transfer the parent coordinator.
- Reused the existing invitation token, expiry, acceptance, and email-template infrastructure. Local/testing responses include the invitation link/token when email delivery is unavailable. Conversion remains separately gated by the existing service check for an active child-tenant administrator.
- Added the administrator email invitation control to the standalone-conversion dialog and updated `gatherly_api/API.md`.
- No invitation was sent, no invitation record was inserted, and no database write was performed during this code implementation.

### Validation
- Frontend TypeScript check passed.
- Frontend full suite: 40 test files, 208 tests passed (includes child-tenant administrator invitation API coverage).
- Frontend lint: 0 errors; 3 existing Fast Refresh warnings remain in AuthProviders.tsx and ThemeProvider.tsx.
- Frontend production build passed.
- PHP syntax check passed for Billing.php; branch detachment database-free regression harness passed all 19 assertions.
- Route smoke test on the configured local API port returned HTTP 401 (missing authorization header), not the previous PHP fatal. No authenticated invitation or conversion was attempted.
- No production database changes, deployment, or GitHub push.
