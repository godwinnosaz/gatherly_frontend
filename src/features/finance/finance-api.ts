import { apiClient, scopedRequestHeaders } from '../../shared/api/api-client'
import { unwrapApiResponse } from '../../shared/api/api-response'

export const financeQueryKey = ['tenant-finance'] as const
export const budgetRequestQueryKey = ['tenant-budget-requests'] as const

export type FinanceAmount = number | string
export type FinanceTransactionType = 'income' | 'expense'
export type FinanceTransactionStatus = 'pending' | 'completed' | 'cancelled'
export type FinanceAccountType = 'main' | 'unit' | 'sub_account'
export type BudgetRequestStatus =
  | 'draft'
  | 'submitted'
  | 'under_review'
  | 'approved'
  | 'declined'
  | 'returned'
  | 'completed'

export interface FinanceSummary {
  total_income: FinanceAmount
  total_expense: FinanceAmount
  balance: FinanceAmount
  recent_transactions?: FinanceTransaction[]
  account_summary?: FinanceAccount[]
  branch_id?: string | null
}

export interface FinanceCategory {
  category_id: string
  name: string
  type: FinanceTransactionType
  description: string | null
  status: string
  is_default: boolean
}

export interface FinanceAccount {
  account_id: string
  account_name: string
  account_type: FinanceAccountType
  opening_balance: FinanceAmount
  current_balance: FinanceAmount
  status: string
  department_id: string | null
}

export interface FinanceTransaction {
  transaction_id: string
  type: FinanceTransactionType
  amount: FinanceAmount
  category_id: string | null
  category_name: string | null
  account_id: string | null
  account_name: string | null
  transaction_date: string
  description: string | null
  reference_number: string | null
  status: FinanceTransactionStatus | null
  has_receipt?: boolean
}

export interface FinanceTransactionPage {
  transactions: FinanceTransaction[]
  pagination: {
    page: number
    limit: number
    total: number
    pages: number
  }
}

export interface FinanceCategoryTotal {
  category_name: string | null
  total: FinanceAmount
}

export interface FinanceReport {
  start_date: string
  end_date: string
  total_income: FinanceAmount
  total_expense: FinanceAmount
  balance: FinanceAmount
  income_by_category: FinanceCategoryTotal[]
  expense_by_category: FinanceCategoryTotal[]
  transactions: FinanceTransaction[]
  account_breakdown: FinanceAccount[]
}

export interface NewFinanceTransaction {
  amount: string
  type: FinanceTransactionType
  category_id: string
  date: string
  account_id?: string
  description?: string
  receipt_file?: File
}

export interface BudgetRequest {
  request_id: string
  requested_by_user_id: string | null
  title: string
  amount: FinanceAmount
  purpose: string
  description: string | null
  status: BudgetRequestStatus
  current_stage: string
  department_id: string | null
  account_id: string | null
  review_comment: string | null
  approval_comment: string | null
  decline_reason: string | null
  created_at: string | null
  updated_at: string | null
}

export interface NewBudgetRequest {
  title: string
  amount: string
  purpose: string
  description?: string
  department_id?: string
  account_id?: string
}

export type BudgetRequestAction = 'submit' | 'review' | 'approve' | 'decline'

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function asRecord(value: unknown, label: string): Record<string, unknown> {
  if (!isRecord(value)) throw new Error(`The API returned an invalid ${label}.`)
  return value
}

function asArray(value: unknown, label: string): unknown[] {
  if (!Array.isArray(value)) throw new Error(`The API returned an invalid ${label}.`)
  return value
}

function asString(value: unknown, label: string): string {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new Error(`The API returned an invalid ${label}.`)
  }
  return value
}

function asId(value: unknown, label: string): string {
  if ((typeof value !== 'string' && typeof value !== 'number') || String(value).trim() === '') {
    throw new Error(`The API returned an invalid ${label}.`)
  }
  return String(value)
}

function optionalString(value: unknown): string | null {
  return typeof value === 'string' ? value : null
}

function optionalId(value: unknown): string | null {
  return typeof value === 'string' || typeof value === 'number' ? String(value) : null
}

function asAmount(value: unknown, label: string): FinanceAmount {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string' && /^-?\d+(?:\.\d+)?$/.test(value)) return value
  throw new Error(`The API returned an invalid ${label}.`)
}

function parseCategory(value: unknown): FinanceCategory {
  const category = asRecord(value, 'finance category')
  if (category.type !== 'income' && category.type !== 'expense') {
    throw new Error('The API returned an invalid finance category type.')
  }
  return {
    category_id: asId(category.category_id ?? category.id, 'finance category ID'),
    name: asString(category.name, 'finance category name'),
    type: category.type,
    description: optionalString(category.description),
    status: String(category.status ?? (category.is_active ? 'active' : 'inactive')),
    is_default: category.is_default === true || category.is_default === 1 || category.is_default === '1',
  }
}

function parseAccount(value: unknown): FinanceAccount {
  const account = asRecord(value, 'finance account')
  const accountType = account.account_type
  if (!['main', 'unit', 'sub_account'].includes(String(accountType))) {
    throw new Error('The API returned an invalid finance account type.')
  }
  return {
    account_id: asId(account.account_id, 'finance account ID'),
    account_name: asString(account.account_name, 'finance account name'),
    account_type: accountType as FinanceAccountType,
    opening_balance: asAmount(account.opening_balance, 'account opening balance'),
    current_balance: asAmount(account.current_balance, 'account current balance'),
    status: asString(account.status, 'finance account status'),
    department_id: optionalId(account.department_id),
  }
}

function parseTransaction(value: unknown): FinanceTransaction {
  const transaction = asRecord(value, 'finance transaction')
  const type = transaction.type
  if (type !== 'income' && type !== 'expense') {
    throw new Error('The API returned an invalid finance transaction type.')
  }
  const rawStatus = transaction.status
  if (rawStatus !== null && rawStatus !== undefined &&
    !['pending', 'completed', 'cancelled'].includes(String(rawStatus))) {
    throw new Error('The API returned an invalid finance transaction status.')
  }
  return {
    transaction_id: asId(transaction.transaction_id ?? transaction.id, 'finance transaction ID'),
    type,
    amount: asAmount(transaction.amount, 'transaction amount'),
    category_id: optionalId(transaction.category_id),
    category_name: optionalString(transaction.category_name),
    account_id: optionalId(transaction.account_id),
    account_name: optionalString(transaction.account_name),
    transaction_date: asString(transaction.transaction_date, 'transaction date'),
    description: optionalString(transaction.description),
    reference_number: optionalString(transaction.reference_number),
    status: (rawStatus as FinanceTransactionStatus | null | undefined) ?? null,
    has_receipt: typeof transaction.receipt_path === 'string' && transaction.receipt_path.trim() !== '',
  }
}

function parsePagination(value: unknown, page: number, limit: number) {
  const pagination = asRecord(value, 'finance transaction pagination')
  const result = {
    page: Number(pagination.page),
    limit: Number(pagination.limit),
    total: Number(pagination.total),
    pages: Number(pagination.pages),
  }
  if (
    !Number.isInteger(result.page) || !Number.isInteger(result.limit) ||
    !Number.isInteger(result.total) || !Number.isInteger(result.pages) ||
    result.page < 1 || result.limit < 1 || result.total < 0 || result.pages < 1
  ) {
    throw new Error('The API returned invalid finance transaction pagination metadata.')
  }
  return { ...result, page: result.page || page, limit: result.limit || limit }
}

function parseFinanceReport(value: unknown): FinanceReport {
  const report = asRecord(value, 'finance report')
  const parseCategoryTotals = (items: unknown, label: string) =>
    asArray(items, label).map((item) => {
      const category = asRecord(item, label)
      return {
        category_name: optionalString(category.category_name),
        total: asAmount(category.total, `${label} amount`),
      }
    })
  return {
    start_date: asString(report.start_date, 'finance report start date'),
    end_date: asString(report.end_date, 'finance report end date'),
    total_income: asAmount(report.total_income, 'reported income'),
    total_expense: asAmount(report.total_expense, 'reported expenditure'),
    balance: asAmount(report.balance, 'reported balance'),
    income_by_category: parseCategoryTotals(report.income_by_category, 'income category totals'),
    expense_by_category: parseCategoryTotals(report.expense_by_category, 'expense category totals'),
    transactions: asArray(report.transactions, 'finance report transactions').map(parseTransaction),
    account_breakdown: asArray(report.account_breakdown, 'finance report accounts').map(parseAccount),
  }
}

const budgetStatuses: BudgetRequestStatus[] = [
  'draft', 'submitted', 'under_review', 'approved', 'declined', 'returned', 'completed',
]

function parseBudgetRequest(value: unknown): BudgetRequest {
  const request = asRecord(value, 'budget request')
  if (!budgetStatuses.includes(request.status as BudgetRequestStatus)) {
    throw new Error('The API returned an invalid budget request status.')
  }
  return {
    request_id: asId(request.request_id ?? request.id, 'budget request ID'),
    requested_by_user_id: optionalId(request.requested_by_user_id ?? request.requested_by),
    title: asString(request.title, 'budget request title'),
    amount: asAmount(request.amount, 'budget request amount'),
    purpose: asString(request.purpose, 'budget request purpose'),
    description: optionalString(request.description),
    status: request.status as BudgetRequestStatus,
    current_stage: asString(request.current_stage, 'budget request stage'),
    department_id: optionalId(request.department_id),
    account_id: optionalId(request.account_id),
    review_comment: optionalString(request.review_comment),
    approval_comment: optionalString(request.approval_comment),
    decline_reason: optionalString(request.decline_reason),
    created_at: optionalString(request.created_at),
    updated_at: optionalString(request.updated_at),
  }
}

export async function getFinanceSummary(branchId = ''): Promise<FinanceSummary> {
  const response = await apiClient.get('/finance/summary', {
    headers: scopedRequestHeaders('tenant', branchId),
  })
  const summary = asRecord(unwrapApiResponse(response), 'finance summary')
  return {
    total_income: asAmount(summary.total_income, 'total income'),
    total_expense: asAmount(summary.total_expense, 'total expenditure'),
    balance: asAmount(summary.balance, 'current finance balance'),
    ...(Array.isArray(summary.recent_transactions)
      ? { recent_transactions: summary.recent_transactions.map(parseTransaction) }
      : {}),
    ...(Array.isArray(summary.account_summary)
      ? { account_summary: summary.account_summary.map(parseAccount) }
      : {}),
    ...(summary.branch_id === undefined ? {} : { branch_id: optionalId(summary.branch_id) }),
  }
}

export async function getFinanceCategories(): Promise<{
  income: FinanceCategory[]
  expense: FinanceCategory[]
}> {
  const response = await apiClient.get('/finance/categories', {
    headers: scopedRequestHeaders('tenant'),
  })
  const categories = asRecord(unwrapApiResponse(response), 'finance categories')
  return {
    income: asArray(categories.income, 'income category list').map(parseCategory),
    expense: asArray(categories.expense, 'expense category list').map(parseCategory),
  }
}

export async function getFinanceAccounts(): Promise<FinanceAccount[]> {
  const response = await apiClient.get('/finance/accounts', {
    headers: scopedRequestHeaders('tenant'),
  })
  return asArray(unwrapApiResponse(response), 'finance account list').map(parseAccount)
}

export interface NewFinanceAccount { account_name: string; account_type: FinanceAccountType; opening_balance: string; account_code?: string; parent_id?: string; }

export async function createFinanceAccount(input: NewFinanceAccount): Promise<FinanceAccount> {
  const response = await apiClient.post('/finance/accounts/create', {
    account_name: input.account_name.trim(),
    account_type: input.account_type,
    opening_balance: input.opening_balance || '0',
    ...(input.account_code?.trim() ? { account_code: input.account_code.trim() } : {}),
    ...(input.parent_id ? { parent_id: input.parent_id } : {}),
  }, { headers: scopedRequestHeaders('tenant') })
  return parseAccount(unwrapApiResponse(response))
}
export async function getFinanceTransactions({
  page,
  limit,
  type,
  accountId,
}: {
  page: number
  limit: number
  type: FinanceTransactionType | ''
  accountId: string
}): Promise<FinanceTransactionPage> {
  const params: Record<string, string | number> = { page, limit }
  if (type) params.type = type
  if (accountId) params.account_id = accountId
  const response = await apiClient.get('/finance/transactions', {
    headers: scopedRequestHeaders('tenant'),
    params,
  })
  const body: unknown = response.data
  return {
    transactions: asArray(unwrapApiResponse(response), 'finance transaction list').map(parseTransaction),
    pagination: parsePagination(isRecord(body) ? body.pagination : undefined, page, limit),
  }
}

export async function getFinanceReceipt(transactionId: string): Promise<Blob> {
  const response = await apiClient.get(`/finance/receipt/${encodeURIComponent(transactionId)}`, {
    headers: scopedRequestHeaders('tenant'),
    responseType: 'blob',
  })
  if (!(response.data instanceof Blob) || response.data.size === 0) {
    throw new Error('The receipt endpoint returned an empty or invalid file.')
  }
  const allowedTypes = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
  if (!allowedTypes.includes(response.data.type)) {
    throw new Error('The receipt file type is not supported.')
  }
  return response.data
}

export async function getFinanceReport({
  startDate,
  endDate,
  accountId,
  categoryId,
  branchId = '',
}: {
  startDate: string
  endDate: string
  accountId: string
  categoryId: string
  branchId?: string
}): Promise<FinanceReport> {
  const params: Record<string, string> = { start_date: startDate, end_date: endDate }
  if (accountId) params.account_id = accountId
  if (categoryId) params.category_id = categoryId
  const response = await apiClient.get('/reports/finance', {
    headers: scopedRequestHeaders('tenant', branchId),
    params,
  })
  return parseFinanceReport(unwrapApiResponse(response))
}

export async function createFinanceTransaction(
  input: NewFinanceTransaction,
): Promise<{ account_id: string; reference_number: string; warning: string | null }> {
  const payload: Record<string, string> = {
    amount: input.amount,
    type: input.type,
    category_id: input.category_id,
    date: input.date,
    ...(input.account_id ? { account_id: input.account_id } : {}),
    ...(input.description?.trim() ? { description: input.description.trim() } : {}),
  }
  let response
  if (input.receipt_file) {
    const form = new FormData()
    Object.entries(payload).forEach(([key, value]) => form.append(key, value))
    form.append('receipt_file', input.receipt_file)
    response = await apiClient.post('/finance/createTransaction', form, { headers: scopedRequestHeaders('tenant') })
  } else {
    response = await apiClient.post('/finance/createTransaction', payload, { headers: scopedRequestHeaders('tenant') })
  }
  const result = asRecord(unwrapApiResponse(response), 'finance transaction result')
  return {
    account_id: asId(result.account_id, 'finance transaction account ID'),
    reference_number: asString(result.reference_number, 'finance transaction reference'),
    warning: optionalString(result.warning),
  }
}

export async function getBudgetRequests(): Promise<BudgetRequest[]> {
  const response = await apiClient.get('/finance/budgetRequests', {
    headers: scopedRequestHeaders('tenant'),
  })
  return asArray(unwrapApiResponse(response), 'budget request list').map(parseBudgetRequest)
}

export async function createBudgetRequest(input: NewBudgetRequest): Promise<BudgetRequest> {
  const response = await apiClient.post('/finance/budgetRequests/create', {
    title: input.title.trim(),
    amount: input.amount,
    purpose: input.purpose.trim(),
    ...(input.description?.trim() ? { description: input.description.trim() } : {}),
    ...(input.department_id ? { department_id: input.department_id } : {}),
    ...(input.account_id ? { account_id: input.account_id } : {}),
  }, { headers: scopedRequestHeaders('tenant') })
  return parseBudgetRequest(unwrapApiResponse(response))
}

export async function updateBudgetRequest(
  requestId: string,
  action: BudgetRequestAction,
  note?: string,
): Promise<BudgetRequest> {
  const body = action === 'review'
    ? { comment: note ?? '' }
    : action === 'approve'
      ? { comment: note ?? '' }
      : action === 'decline'
        ? { reason: note ?? '' }
        : {}
  const response = await apiClient.post(
    `/finance/budgetRequests/${action}/${encodeURIComponent(requestId)}`,
    body,
    { headers: scopedRequestHeaders('tenant') },
  )
  return parseBudgetRequest(unwrapApiResponse(response))
}

