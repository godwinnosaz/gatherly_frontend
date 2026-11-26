# Phase 11: Settings and Configuration

## Pre-implementation contract inventory

This phase was prepared by inspecting the tenant authentication flow, the onboarding contract, the member update contract, the branch CRUD contract, the billing and communication pages, the notification endpoint, and the backend API documentation in `gatherly_api/API.md`.

No new production API routes were invented. The frontend settings page reuses existing API-backed contracts and intentionally leaves unsupported settings in read-only status or an informational message instead of creating mock configuration.

### Verified settings-related endpoints

| Method and path | Verified contract | Decisions taken |
|---|---|---|
| `GET /api/auth/me` | Tenant-authenticated response with `user`, `organization`, `tenant`, `role`, `roles`, and `subscription` object payloads. | Used to populate signed-in account and organization context. |
| `POST /api/onboarding/church` | Tenant-authenticated organization update endpoint; accepts JSON or form data with supported tenant profile fields and an optional `logo` upload. | Used for organization profile save operations only for fields that are supported by the backend (`name`, `organization_type`/`ministry_type`, `denomination`, `location`, `contact_email`, `contact_phone`, `website`, optional `logo`). |
| `GET /api/branches` | Tenant-authenticated branch list; supports `status=all` to fetch active/inactive branches. | Used to load accessible branches for the settings page. |
| `POST /api/branches/update/{id}` | Tenant-authenticated branch update route; updates `name`, `slug`, `address`, `location`, and `status` when authorized. | Used to persist branch settings from the selected branch editor. |
| `GET /api/notifications` | Tenant-authenticated list of notification items for the current user. | Used to show a real notification summary in settings; no preference endpoint was found. |
| `GET /api/billing/status` / `GET /api/billing/entitlements` | Verified billing contract already used by the existing Billing feature. | Settings surfaces link to the existing billing page instead of duplicating billing logic. |
| `GET /api/communication/channels` | Verified communication status contract used by the existing communications experience. | Settings surfaces link to the existing communications page instead of duplicating communication settings. |

### Verified fields and validation rules

#### Organization profile (`POST /onboarding/church`)

Supported persisted fields from the backend model:

- `name`
- `organization_type` (mapped in the model to `tenants.ministry_type`)
- `denomination`
- `location`
- `contact_email`
- `contact_phone`
- `website`
- optional `logo` file upload stored through `ImageAssetStorage::storeLogo()`

Validation constraints logged from the inspection:

- `name`: required, trimmed, minimum length 2 is enforced by the UI and server accepts it as a non-empty tenant name.
- `contact_email`: optional, must be a valid email when filled.
- `website`: optional, must be a valid URL when filled.
- `logo`: optional file upload; the backend strips `logo`/`logo_url` from submitted JSON before storing it when a file is uploaded.

#### Branch settings (`POST /branches/update/{id}`)

Supported persisted fields from the controller/model:

- `name`
- `slug`
- `address`
- `location`
- `status`
- optional `region_id`

Validation constraints logged from the inspection:

- `name`: required and trimmed.
- `slug`: required; lowercase letters, numbers, and hyphens only.
- `status`: `active` or `inactive`.

#### My profile and account security

Supported by the auth contract:

- `GET /auth/me` returns the signed-in user record and organization details.
- The user object contains `name`, `email`, `role`, `tenant_id`, and `user_id`.

Unsupported or intentionally excluded because there is no verified contract in the codebase:

- password change
- current-password verification
- session list/revocation
- logout or revoke-session endpoints exposed in the tenant settings UI
- editing arbitrary member records as if they were the signed-in account

The frontend deliberately treats this as read-only rather than fabricating a password-change flow.

### Permissions and authorization checks

Supported access patterns verified from the backend:

- Tenant authentication is required for organization and branch settings.
- Organization updates use `organization.onboarding.manage` authorization.
- Branch updates use `branches.manage` and tenant/branch access checks.
- Notification reads rely on the authenticated user identity.
- Billing and communications remain behind the existing feature-specific permissions already enforced elsewhere in the app.

No frontend-only permission gate is treated as sufficient. The page displays only sections that match the current verified backend contract and avoids acknowledging unsupported actions as real features.

### Secret-handling approach

- Organization logo uploads are accepted as a file input and sent to `/onboarding/church` as a multipart upload.
- The API does not expose sensitive credentials in the feature responses.
- The existing communication and SMS gateway code keeps credentials encrypted with the server-side SMS credential cipher and presents only safe, masked configuration summaries.
- The settings UI does not print full provider keys or passwords in a form field after save.

### Settings implemented

- Organization profile editing and save flow using `/auth/me` + `/onboarding/church`
- Branch settings list and branch edit flow using `/branches` + `/branches/update/{id}`
- Signed-in account summary using `/auth/me`
- Notification summary using `/notifications`
- Link-outs to the existing Communications, Billing, and Organization structure pages
- Loading, empty, validation, save, and error states

### Settings not implemented and why

- Password changes: no verified backend contract.
- Active session management: no verified tenant API contract.
- User profile editing beyond the signed-in account summary: no verified update-endpoint contract for user accounts separate from member records.
- Notification preference editing: backend exposes notification history/reads, not persisted preference settings at the tenant or user level.
- Communication provider credential editing: backend has SMS gateway save support, but credential fields are intentionally not exposed or echoed back to the client. The feature already requires a dedicated, permission-checked configuration flow elsewhere.
- Billing changes or payment actions: existing billing page handles this without duplication and is not reimplemented in the settings page.
- Organization timezone/currency/other organization-wide preference configuration: no verified backend contract was found in the inspected endpoints.

### Backend gaps and proposed changes

No backend files were modified during this phase because the codebase already exposes the settings functionality this frontend page can safely use.

Outstanding backend gaps discovered during inspection:

1. There is no verified tenant API for changing the signed-in account password or viewing active session records.
2. There is no persisted user-level notification preferences endpoint; only notification history/read-status endpoints are present.
3. There is no verified organization-wide preference endpoint for timezone, currency display, default branch, or similar metadata beyond the onboarding organization profile fields.
4. Communication security and provider credential storage remain backend concerns and should continue to be handled server-side with masked responses only.

### Files created and modified

Created:

- `src/features/settings/settings-api.ts`
- `src/features/settings/SettingsPage.tsx`
- `src/features/settings/settings-api.test.ts`
- `src/features/settings/SettingsPage.test.tsx`
- `docs/development/PHASE_11_SETTINGS_AND_CONFIGURATION.md`

Modified:

- `src/app/router.tsx`
- `src/layouts/TenantLayout.tsx`

### Test, type-check, lint, and build results

Executed as part of the phase validation:

- `npm test`
- `npm run typecheck`
- `npm run lint`
- `npm run build`

No backend migration or deployment work was performed.

### Production API verification

No authenticated production mutation calls were sent to the live API for this phase. The page uses the same tenant-authenticated endpoints that the application already calls during normal operation. Mutation calls exercised during testing were mocked at the frontend layer; no production settings were changed, no passwords were altered, no sessions were revoked, and no provider credentials were touched.

### Final cleanup and validation

During the final Phase 11 cleanup, the settings feature was tightened to stricter data validation and warning cleanup:

- The notification API client now rejects malformed non-array responses instead of silently converting them into an empty list; valid empty arrays remain acceptable.
- The settings page no longer uses effect-driven state synchronization for branch selection or organization form hydration, which removes the newly introduced instance of `setState`-in-effect lint warnings without weakening the app behavior.
- The Phase 11 settings page remains intentionally conservative: it only exposes backend-supported capabilities and shows unsupported security/account features as read-only or informational content.

Validation performed for the final cleanup:

- `npm test` → passed (`32` files, `154` tests)
- `npm run typecheck` → passed
- `npm run lint` → passed with only pre-existing warnings in unrelated shared auth/theme files and non-blocking warnings not introduced by the settings change
- `npm run build` → passed

### Outstanding issues and risks

- Settings remain intentionally limited to backend-supported capabilities.
- Organization settings beyond the verified onboarding contract may require a future backend extension before the frontend can offer them as editable fields.
- Security-sensitive settings are intentionally not surfaced in the UI for safety and compliance.
- The app still relies on the existing Communications and Billing screens rather than duplicating those screens under the settings area.
