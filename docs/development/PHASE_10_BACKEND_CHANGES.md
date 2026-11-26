# Phase 10: Backend Changes

## Scope

Local-only authorization hardening in `gatherly_api/app/controllers/Reports.php`
to support verified Phase 10 report access. No routes, response fields, request
fields, tables, schema, or migrations were added. These changes have not been
deployed.

## Changes

- `summary()` now requires `finance.account.manage` before returning financial
  totals. It resolves the effective branch context and retains the existing
  finance branch-schema check.
- `attendance()` now requires `attendance.mark` and organization-wide access.
  The endpoint returns member-level attendance summaries and has no branch
  filter, so branch-scoped roles are denied.
- `events()` and `members()` now require organization-wide access because
  their queries return tenant-wide data without branch filters.
- `departments()` now requires `finance.account.manage` and organization-wide
  access because its response includes finance account balances as well as
  department counts.
- `export()` rejects unsupported type values and applies per-type access
  checks: finance permission/effective branch scope, attendance permission/
  organization-wide scope, or organization-wide scope for member exports.
- The controller's `requireOrganizationWideReportAccess()` helper relies on
  `Authorization::canAccessAllTenantBranches()`, which recognizes
  `platform_admin`, `super_admin`, and `pastor`.

These are role/permission and access-scope checks only; the API contracts are
otherwise unchanged. Existing tenant authentication remains in place.

## Validation and deployment status

- PHP syntax validation passed using
  `C:\xampp\php\php.exe -l app\controllers\Reports.php`.
- No backend test runner was present/run for these controller-only changes.
- Frontend tests, type checking, lint, and production build are recorded in
  `PHASE_10_REPORTS_AND_ANALYTICS.md`.
- No migrations, production writes, or deployment were performed.
- Production API behavior is not verified for authenticated users. Any
  unauthenticated read-only GET result is recorded in the main Phase 10 report.

## Remaining backend gaps

- `/reports/export` still returns member PII and does not consistently honor
  its advertised filters; the attendance export expects data keys the model
  does not return. The Phase 10 frontend does not use this endpoint.
- `/members/followUpExecutions/{id}` still lacks branch-access authorization.
  The Phase 10 frontend does not call it.
- `/communication/usage` has tenant authentication but no role-specific
  authorization. The Phase 10 page restricts this aggregate view to
  organization-wide roles; server-side enforcement remains recommended.
- Attendance records do not support branch ownership; no branch-specific
  attendance report is enabled.
- Branch-scoped finance account listing remains unsupported by the existing
  API/database contract.
