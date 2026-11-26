# Phase 2: Organization Onboarding

## Status

Frontend onboarding is implemented against the local PHP controller contract and
configured for the deployed API. A successful authenticated onboarding transaction
has not been verified; no organization or account was created in production.

## Implemented

- Three-step onboarding wizard for organization details, optional initial
  departments, and review/confirmation.
- Field validation, retained in-memory values between steps, progress navigation,
  API error/loading states, and a submission lock against duplicate requests.
- Authenticated tenant workspace routes check onboarding status. Incomplete tenants
  are routed to onboarding; completed tenants continue to the existing verified
  workspace foundation.
- Completion is shown only after the API confirms `onboarding_completed` through a
  fresh status request.
- Existing organization fields are prefilled from the tenant profile already
  fetched during sign-in, so review reflects values the backend does not clear when
  an empty string is submitted.
- The signed-in tenant profile is displayed as the primary administrator account.
  The inspected local contract does not allow profile editing for a newly registered owner;
  see the backend limitations below.
- Styling uses existing theme variables and the existing tenant shell/logo. No
  sample organization records or dashboard figures are introduced.

## API contract

All frontend requests use the centralized Axios client, the tenant auth scope, and
`VITE_API_BASE_URL=https://apiv.gatherly.com.ng/api`.

| Method | Path | Payload | Expected use |
|---|---|---|---|
| GET | `/auth/me` | None | Existing sign-in profile request; its organization object is used to prefill fields. |
| GET | `/onboarding/status` | None | Success envelope contains `data: { onboarding_step, onboarding_completed }`. |
| POST | `/onboarding/church` | `{ name, organization_type, denomination, location, contact_email, contact_phone, website }` | Updates the authenticated tenant's organization profile; success data is null unless a logo is uploaded. |
| POST | `/onboarding/departments` | `{ departments: string[] }` | Optionally initializes departments; omitted when none are selected. Success data is null. |
| POST | `/onboarding/complete` | None | Requests completion; success data is null, then the frontend re-reads status before redirecting. |

These paths are confirmed in `Core::resolveAction` and
`app/controllers/Onboarding.php`. The controller resolves tenant identity from the
authenticated request, not from a frontend-supplied tenant ID. Organization fields
map to existing `tenants` columns; `organization_type` maps to `ministry_type`.
Departments are accepted as an array of strings and deduplicated by the backend.

The local onboarding controller also has `POST /onboarding/adminProfile`, but it
looks up a member linked to the authenticated user. Local tenant registration
creates a tenant administrator without a matching member row, so this endpoint
cannot be relied on for a newly registered organization; deployed behavior is
unverified. The wizard shows the
signed-in account as the primary administrator and does not call the unusable
profile endpoint.

There is no branch-creation method in the onboarding controller. General branch
creation is separately gated by role and subscription entitlement, so branch
setup is not included in this onboarding flow.

## Deployed API probe

Two unauthenticated, read-only `GET
https://apiv.gatherly.com.ng/api/onboarding/status` probes returned HTTP 401. DNS
and TLS connection succeeded. Across the two probes, DNS lookup took 1.531-1.532
s, connection 1.750-1.765 s, and TTFB/total 2.750-3.016 s. The latest response
included `Content-Type: application/json`,
`Access-Control-Allow-Methods: GET, POST, OPTIONS, PUT, DELETE`, and standard
security headers. Its sanitized JSON body was
`{"status":false,"message":"Authorization header missing"}`. This indicates the
deployed API rejected the request before an authenticated route result; it does
not verify the authenticated response schema or deployed mutation endpoints. No
authenticated credentials were available, and no production writes were made.

## Backend changes and limitations

`app/libraries/Authorization.php` now defines
`organization.onboarding.manage` for `super_admin` and `fellowship_admin`.
`app/controllers/Onboarding.php` requires that action for organization profile,
administrator profile, department, and completion mutations. Read-only onboarding
status remains available to authenticated tenant users. These local PHP changes
have not been syntax-checked, integration-tested, or deployed during Phase 2.

No database migration was added. The existing tenant and department schema
supports the fields used by the wizard.

## Validation and remaining work

Frontend checks completed:

- `npm test`: passed, 25 tests across 9 files.
- `npm run typecheck`: passed.
- `npm run lint`: passed with three existing Fast Refresh warnings in
  `AuthProviders.tsx` and `ThemeProvider.tsx`; no onboarding warnings.
- `npm run build`: passed; Vite reported a minified chunk larger than 500 kB.

Tests cover API URL/payload/scope wiring, status parsing, required-field
validation, step navigation and value retention, optional departments, API
errors, duplicate-submit locking, and completion based on a confirmed API
status. Theme variables and a narrow-screen layout are used, but a real-browser
mobile/theme visual check and authenticated API transaction were not performed.

Before calling Phase 2 complete:

1. In final backend validation, run PHP syntax checks and focused authorization
   tests for the changed PHP files.
2. Deploy the local backend authorization change through the approved release
   process.
3. With an authorized non-production tenant account, verify status, updates,
   optional departments, completion, and the post-completion route against the
   deployed API. Do not create a production organization solely for this test.
