# Phase 7: Finance Management

## Pre-implementation backend inventory

Inspected the local `Finance` and `Reports` controllers, `User` finance
queries, `Authorization` role map, `Core` route resolver, finance schema dump,
and receipt migration. The existing frontend dashboard uses
`GET /finance/summary` through the centralized client.

| Method and path | Local contract | Access and limitations |
|---|---|---|
| `GET /finance/summary` | Returns `total_income`, `total_expense`, `balance`, up to five recent transactions, account summaries, and branch ID. | Requires `finance.account.manage`; branch scope can return 501 if both finance and account branch columns are unavailable. |
| `GET /finance/transactions?page=&limit=&type=&account_id=` | Tenant transaction rows with top-level pagination metadata when filters/pagination are supplied. `type` accepts `income` or `expense`. | Requires `finance.account.manage`; no search, date, category, or status filter. |
| `POST /finance/createTransaction` | The controller method accepts `amount`, `type`, `category_id` (or legacy `category`), optional `account_id`, `date`, `description`, and `strict_mode`; it returns `account_id`, generated `reference_number`, and optional warning. | Requires `finance.transaction.create` and an active subscription. `Core` resolves explicit URL segments to same-named public methods; the API guide's `POST /finance/transactions` conflicts with that router because the `transactions()` method is the list handler. The UI follows the actual local method route and live write verification is deferred. |
| `GET /finance/categories` | Returns `{ income: [...], expense: [...] }` with active tenant categories. | Tenant authenticated. Category create/update/soft-delete routes require `finance.account.manage`; default categories cannot be edited or deleted. |
| `GET /finance/accounts` | Returns tenant finance accounts with opening/current balances, account type, department, and active/inactive status. | Requires `finance.account.manage`; account create/update/soft-delete/show/tree methods also exist. Controller currently rejects branch-scoped account access with 501. |
| `GET /reports/finance?start_date=&end_date=&account_id=&category_id=` | Returns the requested period, income/expense totals, per-category breakdowns, transaction ledger joined to category/account names, and account breakdown. Dates default to the trailing 30 days when omitted. | Requires `finance.account.manage`; no pagination or transaction status filter. Branch report scope depends on finance/account branch columns. |
| `/finance/budgetRequests` actions | `GET /finance/budgetRequests`; `POST /finance/budgetRequests/create`; `GET /finance/budgetRequests/show/{id}`; `POST /finance/budgetRequests/{submit|review|approve|decline}/{id}`. Create requires title, amount, purpose and accepts optional description, department/account. Review accepts `comment`; approve accepts `comment`; decline accepts `reason`. | Create/submit require `budget.create`; review requires `budget.review`; approve/decline require `budget.approve`. The list action has no explicit action-level authorization and returns all tenant requests, so the UI must not fetch it for roles without finance/review visibility. |
| `GET /finance/receipt/{transaction_id}` | Returns a stored receipt file inline. | Requires `finance.account.manage`; availability depends on the receipt migration and a previously uploaded supported file. |

Roles in the local authorization map:

- Finance summary, transaction listing, accounts, categories, and reports:
  `super_admin`, `pastor`, `fellowship_admin`, `president`, `finance_officer`.
- Transaction creation:
  `super_admin`, `pastor`, `fellowship_admin`, `finance_officer` (plus active
  subscription).
- Budget creation/submission additionally supports `secretary`, `unit_head`,
  and `department_leader`; review supports `secretary`, `fellowship_admin`,
  `super_admin`; approval/decline supports `president`, `super_admin`.

The `finances.amount`, `finance_accounts` balances, and budget amount columns
are `DECIMAL(12,2)`. The schema dump has no finance/account `branch_id`
columns. The controller casts summary/report totals to PHP floats. Transaction
recording uses an atomic balance update and creates `completed` records, but
the current atomic writer does not persist schema fields such as
`payment_method`, `member_id`, or `budget_request_id`. No transaction show,
edit, void, or delete action exists. Offering, tithe, donation, event
contribution, and other income are generic income categories, not a separate
donor/payment ledger. No currency is supplied by these finance responses.

The finance summary endpoint is used instead of `/reports/summary` for finance
cards because the local `/reports/summary` action does not invoke the finance
permission check. No local or production writes, PHP validation, backend tests,
migrations, or deployment are part of this phase.

## Implementation and validation

### Implemented frontend features

- Added a finance page with API-backed income, expenditure, and balance
  summaries; the financial report; category totals; paginated transactions;
  transaction details; and account balances.
- Added report date, account, and category filters and ledger type/account
  filters. Each supported filter is part of the corresponding query key and is
  sent to the API.
- Added authorized transaction entry using the API's category/account records.
  Input is constrained to positive decimal strings with up to two fractional
  digits; the client does not calculate balances or convert/round amounts.
- Added budget-request creation, requester-only draft submission, and
  permission-aware review/approval/decline actions. Creator-only roles do not
  query the endpoint that returns all tenant budget requests.
- Shared the finance summary parser and query contract with the dashboard, so
  dashboard finance values also preserve API-returned decimal strings.
- All finance requests use the existing authenticated Axios client and tenant
  request headers. Mutations invalidate finance, dashboard finance, or budget
  queries as appropriate. Sections expose independent loading, retry, empty,
  authorization, and error states.

### Endpoints used by the frontend

| Method and path | Frontend use |
|---|---|
| `GET /finance/summary` | Finance KPI cards and the existing dashboard finance summary. |
| `GET /finance/transactions?page=&limit=&type=&account_id=` | Paginated ledger; only server-supported filters are offered. |
| `GET /finance/categories` | Income/expense categories for reports and transaction entry. |
| `GET /finance/accounts` | Account list, balances, and supported report/account filters. |
| `GET /reports/finance?start_date=&end_date=&account_id=&category_id=` | Date-bounded report totals, category breakdowns, and transaction details. |
| `POST /finance/createTransaction` | Record an income or expense using the locally routable controller action. The `/finance/transactions` POST contract in the backend guide conflicts with the local route resolver/list method; deployed compatibility remains unverified. |
| `GET /finance/budgetRequests` | Budget history for finance/reviewer roles only; not requested by creator-only roles. |
| `POST /finance/budgetRequests/create` | Create a budget request draft. |
| `POST /finance/budgetRequests/submit/{id}` | Submit the creator's draft. |
| `POST /finance/budgetRequests/review/{id}` | Forward a request for approval. |
| `POST /finance/budgetRequests/approve/{id}` | Approve a request with optional comment. |
| `POST /finance/budgetRequests/decline/{id}` | Decline a request with optional reason. |

The UI does not call the finance receipt, category/account maintenance, or
budget-request show endpoints. No supported edit/delete/void operation exists
for transactions, so none is presented.

### Files created or changed

Created:

- `src/features/finance/finance-api.ts`
- `src/features/finance/FinancePage.tsx`
- `src/features/finance/finance-api.test.ts`
- `src/features/finance/FinancePage.test.tsx`
- `docs/development/PHASE_07_FINANCE_MANAGEMENT.md`

Changed:

- `src/features/dashboard/dashboard-api.ts`
- `src/features/dashboard/DashboardPage.tsx`
- `src/app/router.tsx`
- `src/layouts/TenantLayout.tsx`
- `src/styles/global.css`

Authentication page files and backend files were not changed.

### Financial accuracy, permissions, and limitations

- Decimal strings from the API are displayed without currency symbols,
  conversion, client-side balance arithmetic, or rounding. The API does not
  provide currency metadata; its PHP report/summary methods cast some decimal
  totals to floats, so client code cannot restore precision already lost by
  the server.
- Transaction recording follows the backend's atomic create action. The UI
  does not add donor/member fields, payment methods, or event associations
  because the current writer does not persist them. Generic income categories
  are not represented as a separate donor ledger.
- The frontend gates finance reads and writes by the inspected role map; the
  API's authentication, tenant isolation, permission checks, and subscription
  checks remain authoritative. Budget history is restricted because its list
  action has no requester filter.
- Finance/account branch columns are absent from the inspected schema and the
  account controller rejects branch-scoped access. No decorative branch
  filter or incomplete branch balance is shown.
- The report has no pagination or transaction-status filter. The ledger has no
  search/date/category/status filter. No currency is inferred.
- The backend has no transaction edit, delete, void, or individual-show
  operation. The detail dialog only displays fields returned from the ledger.
- The local route contract for transaction creation conflicts with the API
  guide's `POST /finance/transactions`; the frontend currently uses the local
  controller's `createTransaction` method route, `/finance/createTransaction`.
  This still requires authenticated deployed-API verification.

### Verification results

- `npm test`: **passed**, 21 test files and 89 tests.
- `npm run typecheck`: **passed**.
- `npm run lint`: **passed**. Three existing Fast Refresh warnings remain in
  `src/shared/theme/ThemeProvider.tsx` and `src/shared/auth/AuthProviders.tsx`;
  no new finance lint warnings remain.
- `npm run build`: **passed**. Vite reports the existing advisory that the main
  minified JavaScript chunk exceeds 500 kB.
- Finance-specific tests cover API contract parsing, decimal preservation,
  actual filters and endpoints, invalid response handling, finance access
  restrictions, reporting filters, empty/error/retry states, transaction
  validation and duplicate-submission protection, and budget requester
  visibility/workflow actions.
- A read-only unauthenticated `GET https://apiv.gatherly.com.ng/api/finance/summary`
  returned **HTTP 401**. No authenticated credentials were available, so
  protected live finance reads and all live operations remain unverified.
- No production records were created or changed. No backend validation,
  migration, or deployment work was performed. Phase 8 has not started.

### Deferred to final validation and deployment

- Verify the deployed transaction-creation route and all finance contracts
  using an authorized tenant account.
- Complete the previously deferred backend validation, authorization/schema
  review, migrations, and any approved deployment only in the final project
  stage.
