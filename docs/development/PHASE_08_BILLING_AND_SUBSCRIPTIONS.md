# Phase 8: Billing and Subscription Management

## Pre-implementation endpoint and contract inventory

Reviewed the local `Billing` controller, `BillingService`, `EntitlementService`,
`BachsGateway`, authorization map, route resolver, subscription/payment
migrations, auth profile response, frontend API client, auth provider, router,
and tenant layout. The frontend currently has no billing page or billing query
service. `/auth/me` includes a top-level `subscription` object, but the current
frontend auth profile adapter stores the user and organization only; this phase
uses the dedicated billing endpoints instead and does not change auth files.

| Method and path | Actual contract and access |
|---|---|
| `GET /billing/plans` | Public. Returns active plans, currency, gateway, Bachs environment, trial duration, and annual discount. Plan rows include keys, prices, limits, features, and checkout availability. |
| `GET /billing/status` | Authenticated tenant role with `billing.view`. Returns authoritative plan/status, trial and period dates, cancellation-at-period-end, current plan details, network coverage, and entitlements. |
| `GET /billing/entitlements` | Authenticated tenant role with `billing.view`. Returns plan-derived member, branch, communication, and feature entitlements/current usage. |
| `GET /billing/history?limit=` | Authenticated tenant role with `billing.view`. Returns newest payment records, with a server maximum of 100; no pagination or invoice/receipt URL is returned. |
| `POST /billing/initializeCheckout` | Authenticated tenant role with `billing.manage`. Accepts `plan_key`, `billing_frequency` (`monthly` or `annual`), and optional branch/email/gateway fields. The backend calculates the amount and forces the Bachs gateway. Returns a pending payment and server-provided checkout URL. The route resolver also converts the controller comment's hyphenated action to camel case. |
| `GET /billing/verifyPayment/{ref}` | Authenticated tenant role with `billing.view`. Accepts an internal transaction reference or gateway session ID. For pending Bachs payments, the service may query Bachs server-to-server. Only verified server-side success activates a subscription. |
| `POST /billing/cancel` | Authenticated tenant role with `billing.manage`; optional `reason`. Sets `cancel_at_period_end`; existing access remains until the returned period/trial end. No undo or immediate cancellation action exists. |
| `GET /billing/network` | Authenticated tenant role with `billing.network.manage`; returns parent subscription, billing mode, allowance, and branch coverage. |
| `POST /billing/networkPreviewTransition` | Same network permission; accepts `target_mode` (`centralized` or `independent`); returns consequences and affected branches. |
| `POST /billing/networkConfirmTransition` | Same network permission; accepts `target_mode`, explicit `confirm: true`, and optional notes. Changes the network billing arrangement. |
| `POST /webhooks/bachs` | Public server callback; the backend verifies the Bachs HMAC signature and timestamp. The frontend must not call this endpoint. |
| `POST /billing/setEnterpriseEntitlement` | Platform/enterprise administrative operation, not a tenant billing operation; not exposed in the tenant UI. |

`billing.view` is allowed for `super_admin`, `pastor`, `fellowship_admin`,
`fellowship_coordinator`, and `platform_admin`. `billing.manage` is allowed for
`super_admin`, `fellowship_admin`, and `platform_admin`. Network billing
management is restricted to `super_admin`, `fellowship_coordinator`, and
`platform_admin`. The frontend checks these roles for presentation; backend
authorization remains authoritative.

### Trial, status, and entitlement rules

- The backend grants one 30-day trial, idempotently; it does not reset an
  existing trial. A missing subscription is recovered from the tenant's
  registration timestamp. A missing/unrecoverable record is returned as
  expired/restricted.
- The backend computes effective trial/active/expired state and the final
  three-day trial warning. Network coverage may make a branch effectively
  active despite its own branch subscription state. The UI must display these
  returned values rather than recalculate them.
- Subscription storage includes `trial`, `active`, `expired`, `cancelled`, and
  `past_due`; payment storage includes `pending`, `successful`, `failed`,
  `cancelled`, and `expired`.
- Entitlements include current/limit/remaining member and additional-branch
  usage, automated email usage/limit, bulk-email availability, features, and an
  optional upgrade recommendation.
- Cancellation is scheduled at the end of the current billing period (or trial
  period); it is not an immediate gateway cancellation.

### Plans and gateway evidence

The local plan migrations define Starter, Growth, Advanced, and network tiers,
but the public live `GET /billing/plans` response returned only Starter, Growth,
and Advanced. The UI will use the live catalogue and will not expose local-only
network prices/plans as available online.

The public live response reported currency `NGN`, gateway `bachs`,
`bachs_environment: sandbox`, a 30-day trial, and a 12% annual discount:

| Live plan | Monthly | Annual | Live API member limit | Additional branches |
|---|---:|---:|---:|---:|
| Starter | NGN 3500 | NGN 36960 | 100 | 0 |
| Growth | NGN 8500 | NGN 89760 | 500 | 1 |
| Advanced | NGN 18500 | NGN 195360 | 1000 | 3 |

The live Growth plan's numeric `member_limit` is 500 while its feature text says
"Unlimited members under fair-use policy". The frontend will show the API
fields as supplied and flag this inconsistency rather than normalize it.
Prices/features in the UI come from the API, not hardcoded plan records.

The local config says VPay integration has been removed and the service forces
Bachs, although legacy VPay webhook code/schema remains. The local Bachs adapter
supports a sandbox fallback that can produce a synthetic checkout session when
no API key is configured; this is not payment confirmation. No payment is
considered successful in the frontend until the authenticated verification
endpoint returns the backend's successful status. The public plans endpoint
reports the deployed gateway environment as sandbox; no production payment was
initiated.

## Implementation and validation

### Implemented

- Added the tenant Billing page at `/app/billing` with the server-reported
  subscription state, trial/period information, cancellation-at-period-end,
  entitlement usage, live plan catalogue, payment history, pending checkout
  details, and network billing overview for authorized network managers.
- Added monthly/annual plan selection, server-priced Bachs checkout
  initialization, pending-payment verification, permission-aware scheduled
  cancellation, and preview/acknowledgement before network billing changes.
- Added a public `/dashboard/billing` return route. It carries the provider
  query string through the existing login redirect without modifying
  authentication pages. A browser `status=success` is never treated as proof
  of payment; the page asks the authenticated verification endpoint and only
  displays server-returned payment status.
- Checkout is guarded against repeat submissions and is disabled while a
  pending transaction exists. Checkout URLs must use HTTPS and a `bachs.io`
  host. Server-returned plan prices and transaction amounts are displayed
  without client-side payment calculation; payment amounts remain decimal
  strings where returned by the API.
- Role checks control presentation and requests; backend authorization
  remains authoritative. Successful cancellation, verification, and network
  changes refresh their related TanStack Query data.
- Loading, retryable error, empty history, sandbox, callback, pending-payment,
  and success/error feedback states are included. Billing-specific styles use
  the existing application theme and responsive layout conventions.

### Phase 8 frontend files

Created:

- `src/features/billing/billing-api.ts`
- `src/features/billing/use-billing.ts`
- `src/features/billing/BillingPage.tsx`
- `src/features/billing/BillingCallbackRoute.tsx`
- `src/features/billing/billing-api.test.ts`
- `src/features/billing/BillingPage.test.tsx`
- `src/features/billing/BillingCallbackRoute.test.tsx`

Modified:

- `src/app/router.tsx`
- `src/layouts/TenantLayout.tsx`
- `src/styles/global.css`
- `docs/development/PHASE_08_BILLING_AND_SUBSCRIPTIONS.md`

`src/features/auth/pages/AuthPage.tsx` and its test were not modified.

### API integration and verification

The new service uses the existing centralized authenticated API client and the
contracts inventoried above. It calls the public plans endpoint and, according
to the signed-in role, the tenant status, entitlements, history, payment
verification, checkout, cancellation, and network billing endpoints. It does
not call the Bachs webhook. Endpoint payloads and responses are validated into
typed frontend data; HTTP/API errors continue through the existing API client's
error handling rather than being converted to success-shaped defaults.

Only public `GET /billing/plans` was live-verified; it returned the three plan
rows and sandbox catalogue documented above. Authenticated status, entitlement,
history, checkout, verification, cancellation, and network operations were not
live-verified because no authorized tenant credentials were available. No
checkout was initialized and no production or tenant billing data was changed.
The deployment environment reports Bachs sandbox, and the local gateway
adapter's sandbox fallback must not be interpreted as a verified payment.

### Automated checks

| Check | Result |
|---|---|
| `npm test` | Passed: 24 test files, 107 tests. This includes billing API, page, callback, permissions, pending-payment verification, duplicate checkout prevention, cancellation, network transition acknowledgement, empty/error states, and existing application tests. |
| `npm run typecheck` | Passed (`tsc -b`). |
| `npm run lint` | Passed. Three existing Fast Refresh warnings remain in `src/shared/theme/ThemeProvider.tsx` and `src/shared/auth/AuthProviders.tsx`; no billing lint warning was reported. |
| `npm run build` | Passed. Vite reports the existing generated JavaScript bundle exceeds 500 kB (main chunk 756.90 kB before gzip); no build error. |

### Limitations and deferred work

- Billing history is limited to the latest 100 records; the backend contract
  provides no pagination or invoice/receipt URL.
- No payment gateway other than Bachs is enforced by the inspected backend.
  The deployed environment currently reports sandbox, so the interface
  communicates that checkout remains pending until backend verification.
- Authenticated live API verification, final backend validation, and deployment
  remain outstanding and deferred to the final project stage.
- The repository's `git` executable is unavailable in this environment, so a
  `git status` snapshot could not be collected. The file list above enumerates
  this Phase 8 implementation; no backend files were edited and no work on
  Phase 9 was started.
