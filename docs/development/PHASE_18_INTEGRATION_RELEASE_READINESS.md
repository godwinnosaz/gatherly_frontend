# Phase 18 — Integration and Release-Readiness Audit

Date: 2026-11-21
Scope: Read-only frontend/backend source audit and local API health verification.

## Executive result

The recovered frontend and PHP API are present in the local workspace. The frontend's development environment targets `http://127.0.0.1:8766/api`. A read-only GET to `/health` returned HTTP 200 and reported the API online.

The frontend currently passes its complete automated verification suite: 196 tests across 39 files, TypeScript typecheck, lint (0 errors), and production build. Lint retains three existing React Fast Refresh warnings.

This is a source-level readiness assessment, not a production certification. No authenticated end-to-end requests, database mutations, migrations, payment flows, email/SMS dispatch, or production calls were performed.

## Route and API surface inventory

### Public and authentication
- Public: `/`, `/events/:eventId`, `/login`, `/register`, `/platform/login`, `/dashboard/billing`.
- Tenant protected: `/app` and its onboarding, structure, members, events, attendance, finance, billing, engagement, communications, reports and settings routes.
- Platform protected: `/platform`, admins, audit logs and entitlements.
- Tenant and platform route guards use separate auth contexts and separate token stores.
- API client selects the token by explicit request scope and removes the internal scope header before sending.
- A 401 response dispatches a scope-specific expiry event; tenant and platform sessions are cleared independently.

### Feature API modules present
- Authentication, onboarding, members, organization structure, events, attendance, finance, billing, communications, dashboard, engagement, reports, settings and platform administration.
- Dedicated API unit tests exist for the listed feature modules.
- Branch-aware requests use `X-Branch-ID` through `scopedRequestHeaders` where the feature supplies a branch selection.

### Backend controllers present
Auth, Onboarding, Tenants, Members, Departments, Roles, Branches, Regions, Events, Attendance, Finance, Approvals, Reports, Billing, Communication, Flows, Notifications, Intelligence, AI, Platform, Users, Webhooks and Health.

## Contract findings

1. **API reference drift:** `gatherly_api/API.md` describes itself as a controller-level catalogue and some examples do not match the exact action-based route style used by the frontend. The Core router resolves explicit public controller methods and converts hyphenated action names to camelCase. Examples checked against actual source include:
   - `/finance/createTransaction` → `Finance::createTransaction()`
   - `/platform/create-admin` → `Platform::createAdmin()`
   - `/members/show/{id}` → `Members::show()`
   - `/members/update/{id}` → `Members::update()`
   These are valid under the current router. Do not “correct” these frontend paths solely from the abbreviated API table.
2. **Registration contract:** frontend expects a registration acknowledgement with `next_step: "login"`, then explicitly returns the user to sign-in rather than assuming a session exists. Existing UI tests cover this behavior.
3. **Platform identity:** platform login/profile/logout use a separate platform token scope. The backend has dedicated platform login, profile, logout, permission and audit actions.
4. **Finance transaction path:** frontend calls the controller's explicit `createTransaction` action; list and report calls use the respective `transactions` and `reports/finance` actions.
5. **Branch context:** member listing, dashboard and finance report paths carry branch scope where applicable. Static inspection cannot prove database-level isolation; backend tenant and branch authorization still requires controlled integration tests using isolated local fixtures.

## Authorization and isolation assessment

- Frontend guards separate tenant and platform route trees. These guards are navigation controls, not a security boundary; backend authorization remains authoritative.
- Platform API endpoints in the reviewed controller enforce granular permissions for administrator listing/creation, permission assignment/revocation and audit-log access.
- Reviewed member controller paths perform tenant-scoped member lookups and branch access checks for member detail/update/delete operations.
- The API reference states that tenant resource access is tenant-scoped and branch/region/member access can depend on assignments and role.
- No cross-tenant or cross-branch adversarial tests were run in this phase. Do not treat frontend role-based hiding as proof of backend authorization.

## Verification results

- Local API health: HTTP 200, API reports online.
- Vitest: 196 passed, 39 test files passed.
- TypeScript: `npm run typecheck` passed.
- Oxlint: 0 errors; 3 existing `react(only-export-components)` warnings:
  - `src/shared/theme/ThemeProvider.tsx` — `useTheme`
  - `src/shared/auth/AuthProviders.tsx` — `useTenantAuth`, `usePlatformAuth`
- Production build: passed.
- Main JS bundle: 430.01 kB minified, 137.63 kB gzip.

## Gaps and next actions

1. Update or regenerate `gatherly_api/API.md` from actual controller actions so documented routes and verbs match the router implementation. Treat this as documentation work, not a frontend endpoint rewrite.
2. Add local integration tests using isolated test tenants and branches for cross-tenant denial, branch membership enforcement, role/permission denial, and expired-subscription entitlement enforcement.
3. Run authenticated read-only frontend smoke tests against the local XAMPP API using dedicated test accounts; avoid real communications or payment dispatch.
4. Verify onboarding, member creation/association, event/attendance, finance, billing callback and platform admin workflows in a browser at desktop and mobile breakpoints.
5. Review and establish a deliberate Git recovery baseline before any first commit. Do not stage or commit recovered files automatically.

## Safety boundary observed

No production endpoint was called. No database writes, migrations, test scripts with write behavior, payment initialization, email/SMS dispatch, source-control staging, commit or deployment was performed. No backend or frontend source behavior was changed in this phase; this file is the only intended addition.
