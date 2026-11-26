# Phase 9: Engagement, Communications, and Follow-ups

## Pre-implementation contract inventory

This inventory was prepared before frontend implementation by inspecting
`API.md`, the `Notifications`, `Communication`, and `Members` controllers,
`Authorization`, `Controller`, `Core`, the `User` model, follow-up and
communication services, relevant database migrations/schema, the frontend
central API client, member API, router, shared components, and tenant layout.
The frontend already targets `https://apiv.gatherly.com.ng/api`; this phase
does not change that configuration or authentication.

### Announcements and notifications

| Method and path | Verified behavior and contract |
|---|---|
| `GET /notifications/announcements` | Tenant-authenticated. Returns only rows with the current tenant ID and `status = published`, ordered by creation time. The announcement row includes `announcement_id`, `user_id`, `tenant_id`, `title`, `content`, `target_audience`, `status`, `created_at`, and `updated_at`. The controller does not paginate or filter audience/branch. |
| `GET /notifications` | Tenant-authenticated. Returns all notification records for the authenticated user and tenant, ordered newest first. Stored fields include `notification_id`, `title`, `message`, `type`, `is_read`, and timestamps. There is no separate unread-count endpoint or pagination. |
| `POST /notifications/read/{id}` | Tenant-authenticated. ID may resolve to the public `notification_id`; the model scopes the lookup/update to the authenticated user and tenant. A missing notification returns 404. Success has no structured record payload. |
| `POST /notifications/readAll` | Tenant-authenticated. Marks all notifications for the authenticated user and tenant as read; success has no structured record payload. |

Announcement writes/details are not exposed by the inspected controller.
Although the database has `draft`, `published`, and `archived` statuses and a
`target_audience` column, the API only returns published records and does not
provide an authoring, publishing, branch-targeting, detail, search, or
pagination contract.

### Follow-up automation and member history

| Method and path | Verified behavior and contract |
|---|---|
| `GET /members/followUps?page=&limit=&status=&branch_id=` | Requires `members.followups.view`. Returns `{ campaigns, pagination: { page, limit, total, pages } }`. Page is at least 1; limit is clamped to 1–100 (default 50). Campaign rows include stored fields plus step/execution counts, last activity, delivered/failed counts, and a server-calculated delivery rate. Tenant filtering is enforced in the model. A supplied branch is checked by the controller. |
| `GET /members/followUp/{id}` | Requires `members.followups.view`; tenant-scoped campaign lookup and branch access check. Returns `{ campaign, audience, steps, executions, analytics }`; executions include member names, message templates, and delivery/error status and are therefore treated as sensitive. |
| `POST /members/followUp` or `/members/createFollowUp` | Requires `members.followups.create` and active `email.automated` entitlement. Creates campaign, audience, and steps; response is `{ campaign_id, status }`. Body fields include `name`, optional `description`, `audience_type` (`single`, `selected`, `filter`), `schedule_type` (`immediate`, `scheduled`), optional `scheduled_at`, `timezone`, `status` (`draft`, `active`, or `paused` at creation), `trigger_type`, optional `trigger_config`, `audience`, and `steps`. Branch scope is supplied by the existing `X-Branch-ID`/`branch_id` context. |
| `POST /members/updateFollowUp/{id}` | Requires `members.followups.update`; tenant lookup and campaign branch check. Supports `name`, `description`, `status`, `trigger_type`, `trigger_config`, `schedule_type`, `scheduled_at`, `timezone`, and replacement `steps`. The controller does not update the audience definition. Response includes `campaign_id`. |
| `POST /members/activateFollowUp/{id}`, `/pauseFollowUp/{id}`, `/resumeFollowUp/{id}` | Requires `members.followups.update`; each performs a validated status transition and returns campaign ID/status. |
| `POST /members/archiveFollowUp/{id}` | Requires `members.followups.delete`; validates transition and archives. |
| `DELETE /members/deleteFollowUp/{id}` | Requires `members.followups.delete`; tenant and campaign branch checks. Cannot delete a campaign with historical executions; API instructs callers to archive instead. |
| `POST /members/executeFollowUp/{id}` | Requires `members.followups.execute` and active `email.automated` entitlement. **Dispatches email or SMS**. Body accepts optional `run_token` and `channel`; this is an external communication side effect and will not be invoked during this phase's live verification. |
| `GET /members/followUpAnalytics/{id}` | Requires `members.followups.view`, tenant lookup, and branch check. Returns server-derived execution totals and delivery/failure rates. |
| `GET /members/memberFollowUpHistory/{memberId}` | Requires `members.followups.view`; tenant member check and optional branch check; returns up to 50 execution records including message templates and failure reasons. |
| `GET /members/followUpExecutions/{id}` | Requires `members.followups.view` and tenant campaign lookup, but the inspected action does not call `requireBranchAccess`; it will not be used by the frontend. Campaign detail already includes a branch-checked recent execution list. |

Campaign triggers supported by server validation include `manual`,
`scheduled`, `new_member`, `inactive_member`, `birthday`, `event_attended`,
`new_month`, and `new_year`. Inactivity thresholds are 1–365 days; birthday
offsets are 0–30 days; event-attended triggers require `event_id`. Audience
selection supports one member, selected member IDs, or a filter limited to
`status`, `gender`, `marital_status`, `department_id`, and `branch_id`.
Campaign steps require at least one message template (maximum 1,600
characters), with non-negative delay and `minutes`, `hours`, `days`, or
`weeks`. Status transitions are server-validated. The backend treats
follow-ups as automated message campaigns; it has no manual pastoral note,
outcome, assignment, or due-date record API.

Roles from `Authorization`:

- `members.followups.view`: `super_admin`, `pastor`, `fellowship_admin`,
  `department_leader`.
- `members.followups.create` and `.update`: `super_admin`, `pastor`,
  `fellowship_admin`.
- `members.followups.execute`: `super_admin`, `pastor`, `fellowship_admin`,
  `department_leader`.
- `members.followups.delete`: `super_admin`, `fellowship_admin`.

Backend authorization and subscription enforcement remain authoritative.
Branch context will be sent for branch-scoped follow-up requests; the
frontend will not call the execution-history action lacking an explicit
branch-access check.

### Communication channels

| Method and path | Verified behavior and contract |
|---|---|
| `GET /communication/usage?period=YYYY-MM` | Tenant-authenticated. Returns billing policy, summary totals/currency, per-channel aggregates, and at most 50 recent records. Defaults to the current period; malformed period falls back to current month. Usage records expose recipient counts, estimated/actual costs, dispatch and delivery status, and timestamps. |
| `POST /communication/estimate` | Tenant-authenticated calculation only. Body: `channel` (`whatsapp` or `sms`), `recipient_count` (minimum 1), optional `category`. Returns unit/total estimated NGN cost, currency, billing model, and notice; it does not dispatch a message. |
| `GET /communication/channels` | Tenant-authenticated. Returns WhatsApp connection state and SMS configured/provider/enabled state. |
| `POST /members/sendEmail` | Requires `members.email.send` and active `email.bulk` entitlement. Body accepts `subject` (1–255 chars), `message` (1–50,000 chars), and either `member_ids`, `member_id`, or `all_members: true`. `all_members` is capped at 500 active recipients in the selected branch context. Returns total/sent/failed and per-recipient results; failures may be returned with HTTP 502. Email is sent immediately. |
| `POST /members/sendSms` | Requires `members.sms.send` and active subscription. Body requires `message` (1–1,600 chars) and 1–100 `member_ids`; optional `request_id` is 16–64 safe characters and supports duplicate replay. Only `{first_name}`, `{last_name}`, `{full_name}`, `{phone}`, and `{church_name}` variables are accepted. Requires a configured enabled tenant httpSMS gateway. Returns `{ request_id, queued, failed, results }`; statuses and provider errors are returned per message. |
| `GET /members/smsHistory?limit=` | Requires `members.sms.send`. Returns `{ messages }`, capped by model at 100 (default 50); records include recipient/member, body, provider, delivery/dispatch status, errors, and timestamps. Branch context is supported. |
| `GET /members/smsGateway` | Requires `members.sms.configure`; returns safe provider, sender, URL, enabled/configured state (not credential). |
| `POST /members/saveSmsGateway` | Requires `members.sms.configure`; changes provider configuration and stores an encrypted API key. Not required for Phase 9 UI. |
| `POST /communication/saveWhatsapp` | Requires `branches.manage`; accepts `waba_id`, `phone_number_id`, `phone_number`, optional `display_name`. This records onboarding settings; the inspected API exposes no WhatsApp dispatch endpoint. |

Email send roles are `super_admin`, `pastor`, `fellowship_admin`,
`department_leader`, and `fellowship_coordinator`. SMS send roles exclude
`fellowship_coordinator`. SMS configuration is limited to `super_admin` and
`fellowship_admin`. The backend handles tenant/branch recipient resolution.
The SMS service stores consent/opt-out records, but the inspected send path
does not enforce them and there is no consent-read API. SMS dispatch is
therefore withheld from the frontend. Email dispatch requires explicit
confirmation; the frontend prevents duplicate clicks while a request is
pending, but the email API does not expose a request idempotency key.

### Unsupported or ambiguous capabilities and backend gaps

- No announcement create/edit/publish/archive/detail endpoint exists. Add
  tenant-scoped announcement read/write actions with explicit authorization,
  validated target audiences and branch scoping before adding authoring UI.
- No manual member care/follow-up notes, outcomes, assignments, due dates, or
  pastoral case privacy model exists. Add a dedicated tenant/member/branch
  scoped API and permission contract before implementing these workflows.
- No push-notification endpoint is routed through the tenant API. Firebase
  helper methods in the base controller are not a supported tenant contract.
- In-app notifications are readable and can be marked read, but the API has
  no creation, navigation-target, unread-count, or pagination contract.
- No reusable communication template CRUD/list contract exists. Follow-up
  steps store a `message_template`, but that is campaign-specific.
- No global engagement dashboard/analytics endpoint exists. Per-campaign
  analytics and communication usage are available, but no unsupported global
  statistics will be calculated.
- WhatsApp configuration is present, but message dispatch is not exposed.
- The standalone execution-history action omits a branch-access check. The
  frontend will avoid it; backend owners should add the same campaign branch
  check used by campaign detail before making it available to branch-scoped
  users.

## Implementation

The frontend adds these capabilities using the existing authenticated API
client, tenant session, TanStack Query, shared UI controls, and online API
base URL:

- **Announcements:** list published organization announcements and search
  the records already returned by the API. This search is local because the
  endpoint has no search or pagination contract. No unsupported authoring,
  publication, archive, or audience controls are shown.
- **Notifications:** list the authenticated user's returned notifications,
  derive the unread count from that complete response, and mark one or all
  records read. Query data is refreshed after success. No notification
  navigation action is fabricated.
- **Follow-up campaigns:** list by server page/status and selected branch,
  search the current page, display backend campaign analytics and recent
  executions, and create campaigns as **drafts only**. Existing drafts can
  be updated; permitted users can pause or archive supported campaigns.
  Activation, resume, execution, deletion, and execution-history requests
  are deliberately not exposed. The schema does not persist a communication
  channel, while the scheduled runner defaults to SMS and manual execution
  defaults to email; activating or executing could therefore send an
  unintended channel. Department leaders do not receive organization-wide
  campaign details, and branch context is supplied on scoped requests.
- **Communications:** display channel readiness, server-reported usage and
  SMS history for roles the API permits. Email composition uses selected
  active member IDs and a confirmation step, reports per-recipient backend
  results, and invalidates usage after dispatch. The browser does not
  calculate or alter costs. SMS dispatch is withheld because backend
  recipient selection does not enforce stored opt-outs; WhatsApp dispatch
  is absent from the API.
- **Access and error states:** role-aware controls avoid issuing restricted
  follow-up/history queries; server authorization remains authoritative.
  Forms guard duplicate email dispatch while pending. Loading, empty, retry,
  and API-error states are provided where applicable. Mutations invalidate
  related query data.

No backend files, migrations, authentication files, or `AuthPage` files were
changed. No production write or communication dispatch was made.

## Files created and changed

Created:

- `src/features/engagement/engagement-api.ts`
- `src/features/engagement/use-engagement.ts`
- `src/features/engagement/EngagementPage.tsx`
- `src/features/engagement/engagement-api.test.ts`
- `src/features/engagement/EngagementPage.test.tsx`
- `src/features/communications/communications-api.ts`
- `src/features/communications/use-communications.ts`
- `src/features/communications/CommunicationsPage.tsx`
- `src/features/communications/communications-api.test.ts`
- `src/features/communications/CommunicationsPage.test.tsx`
- `docs/development/PHASE_09_ENGAGEMENT_AND_COMMUNICATIONS.md`

Modified:

- `src/app/router.tsx`
- `src/layouts/TenantLayout.tsx`
- `src/styles/global.css`

## Endpoint integration and contract notes

The page calls these inspected backend routes:

- Announcements/notifications: `GET /notifications/announcements`,
  `GET /notifications`, `POST /notifications/read/{id}`, and
  `POST /notifications/readAll`.
- Follow-up campaigns: `GET /members/followUps`,
  `GET /members/followUp/{id}`, `POST /members/followUp` (draft creation),
  `POST /members/updateFollowUp/{id}`,
  `POST /members/pauseFollowUp/{id}`, and
  `POST /members/archiveFollowUp/{id}`.
- Recipient and branch selection: existing `GET /members` and branch-list
  API through the shared members service.
- Communications: `GET /communication/channels`,
  `GET /communication/usage?period=YYYY-MM`,
  `GET /members/smsHistory?limit=50`, and confirmed
  `POST /members/sendEmail`.

The request/response fields and backend authorization/entitlement rules for
these routes are inventoried above. The frontend does not call
`POST /members/sendSms`, `POST /members/executeFollowUp/{id}`,
`GET /members/followUpExecutions/{id}`, or any unsupported endpoint.
Campaign create/update and communication delivery remain subject to the
backend's existing permission, tenant, branch, and subscription enforcement.

## Testing and verification

- `npm test`: **passed**, 28 test files and 129 tests. The new isolated
  Phase 9 API and UI tests cover contract parsing, announcement/notification
  views, follow-up permissions and draft-only creation, communication
  dispatch confirmation and duplicate-submit prevention, channel/history
  behavior, and error/empty states. All API and dispatch responses in
  automated tests are mocked; this is not evidence of live dispatch.
- Phase 9 focused test rerun after final test changes: **passed**, 4 test
  files and 22 tests.
- `npm run typecheck`: **passed** (`tsc -b`).
- `npm run lint`: **passed**. It reports three existing
  `react(only-export-components)` Fast Refresh warnings in
  `src/shared/theme/ThemeProvider.tsx` and `src/shared/auth/AuthProviders.tsx`;
  these files are unchanged.
- `npm run build`: **passed**. Vite reports the existing/overall main
  minified chunk exceeds 500 kB (805.16 kB); Phase 8 also recorded a
  large-bundle advisory. Splitting is a separate optimization and was not
  part of Phase 9.

The full test run prints a Vitest/jsdom environment-performance advisory;
it is informational and not a test failure.

## Production verification and outstanding gaps

- The frontend API target remains
  `https://apiv.gatherly.com.ng/api`; no localhost configuration was added.
- A safe unauthenticated `GET /notifications/announcements` was attempted
  against production and returned **HTTP 401**. No tenant records were
  returned. Valid authenticated tenant credentials were unavailable, so
  authenticated read verification is outstanding.
- No production dispatch, notification mutation, campaign mutation, or
  other production write was performed.
- Backend gaps remain: announcement authoring/targeting, manual pastoral
  follow-up notes and assignments, notification pagination/navigation
  targets, push delivery, reusable communication templates, WhatsApp
  dispatch, SMS opt-out enforcement/consent-read API, and a branch check on
  `GET /members/followUpExecutions/{id}`. See the inventory above for
  proposed backend work.
- Email dispatch consent must be managed under the organization's policy;
  the inspected email endpoint does not expose a recipient-consent contract.
- Campaign activation and execution remain intentionally unavailable until
  the backend persists and enforces a selected communication channel.
- No backend deployment or final backend validation was performed. Phase 10
  has not started.
