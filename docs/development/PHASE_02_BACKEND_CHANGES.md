# Phase 2 Backend Changes

## Changes made locally

- Added the `organization.onboarding.manage` authorization action for
  `super_admin` and `fellowship_admin` in
  `gatherly_api/app/libraries/Authorization.php`.
- Required that action on the mutating organization onboarding endpoints in
  `gatherly_api/app/controllers/Onboarding.php`. The read-only status endpoint
  remains available to authenticated tenant users.

The new-tenant registration path creates the initial administrator with the
`super_admin` role, which is permitted to complete onboarding. The action is
limited to organization administrators and does not accept or trust a tenant ID
from the frontend.

## Database and deployment

- No schema or migration changes.
- Not deployed. These changes must be PHP syntax-checked, authorization-tested,
  reviewed, and deployed before the frontend can rely on the role restriction.
- No production database changes were made.

## Known onboarding contract gap

`POST /onboarding/adminProfile` expects a member row linked to the authenticated
user. The local tenant registration path does not create that member row. The
frontend therefore treats the signed-in user profile as the primary administrator
and does not submit to this endpoint. A separate backend change is needed if
editable administrator profile fields are required for new organizations.
