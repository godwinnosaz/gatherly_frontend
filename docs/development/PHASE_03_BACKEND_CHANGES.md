# Phase 3 Backend Changes

All changes below are local and unvalidated. They were made only to support the
organization structure behavior implemented in the frontend.

## Changes

### Branches controller

`gatherly_api/app/controllers/Branches.php`

- `GET /branches?status=inactive` and `status=all` now request inactive branch
  records only for roles with organization-wide branch access. Other callers
  retain their previous accessible active-branch scope.
- `POST /branches/update/{id}` now checks the tenant-owned branch including
  inactive records before checking access. Reactivation of an inactive branch
  requires organization-wide branch access and still passes the existing
  `branches.manage` authorization and active-subscription checks.
- Existing branch status, tenant scope, and authorization checks are retained.

### Departments controller and model

`gatherly_api/app/controllers/Departments.php` and
`gatherly_api/app/models/User.php`

- Department names are trimmed and empty names rejected.
- Create/update check for an existing same-tenant name and return HTTP 409 for a
  duplicate. Update excludes the department being edited.
- Added `User::getDepartmentByName()` for the tenant-scoped lookup. The database
  collation determines case comparison. No schema constraint or migration was
  introduced; this is a sequential duplicate guard, not a database-level
  concurrency guarantee.

### Regions controller

`gatherly_api/app/controllers/Regions.php`

- Region metadata updates now preserve the existing status when the request
  omits `status`, instead of reading an undefined request field. Invalid explicit
  values continue to fall back to `active`.

## Validation and deployment

- PHP syntax validation and backend tests were not run; both are deferred to the
  final validation stage.
- No migration was added or executed.
- No production data was changed.
- Not deployed. These changes require review, PHP validation, backend tests, and
  deployment through the approved release process before frontend use depends on
  them.

