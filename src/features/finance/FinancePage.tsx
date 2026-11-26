import { zodResolver } from '@hookform/resolvers/zod'
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  Plus,
  RefreshCw,
  Wallet,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { z } from 'zod'
import { ApiError } from '../../shared/api/api-error'
import { useTenantAuth } from '../../shared/auth/AuthProviders'
import { Badge } from '../../shared/components/Badge'
import { Button } from '../../shared/components/Button'
import { EmptyState, ErrorState, LoadingIndicator } from '../../shared/components/Feedback'
import { Input, Select } from '../../shared/components/FormControls'
import { Modal } from '../../shared/components/Modal'
import { PageHeader } from '../../shared/components/PageHeader'
import { dashboardQueryKey } from '../dashboard/dashboard-api'
import {
  budgetRequestQueryKey,
  createBudgetRequest,
  createFinanceTransaction,
  createFinanceAccount,
  financeQueryKey,
  getBudgetRequests,
  getFinanceAccounts,
  getFinanceCategories,
  getFinanceReport,
  getFinanceReceipt,
  getFinanceSummary,
  getFinanceTransactions,
  updateBudgetRequest,
  type BudgetRequest,
  type BudgetRequestAction,
  type FinanceAccount,
  type FinanceAccountType,
  type FinanceCategory,
  type FinanceTransaction,
  type FinanceTransactionType,
  type NewBudgetRequest,
  type NewFinanceTransaction,
} from './finance-api'

const pageSize = 25
const financeRoles = ['super_admin', 'pastor', 'fellowship_admin', 'president', 'finance_officer']
const transactionCreateRoles = ['super_admin', 'pastor', 'fellowship_admin', 'finance_officer']
const budgetCreateRoles = [
  ...financeRoles,
  'secretary',
  'unit_head',
  'department_leader',
]
const budgetListRoles = [...financeRoles, 'secretary']

const amountSchema = z
  .string()
  .regex(/^(?=.*[1-9])\d{1,10}(?:\.\d{1,2})?$/, 'Enter an amount greater than zero with up to two decimal places.')

function isValidDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const parsed = new Date(`${value}T00:00:00.000Z`)
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value
}

const transactionSchema = z.object({
  amount: amountSchema,
  type: z.enum(['income', 'expense']),
  category_id: z.string().min(1, 'Choose a category.'),
  date: z.string().refine(isValidDate, 'Choose a valid transaction date.'),
  account_id: z.string(),
  description: z.string().max(2000, 'Use 2,000 characters or fewer.'),
})

const budgetSchema = z.object({
  title: z.string().trim().min(1, 'Enter a budget request title.').max(255, 'Use 255 characters or fewer.'),
  amount: amountSchema,
  purpose: z.string().trim().min(1, 'Describe the purpose of this budget request.'),
  description: z.string().max(2000, 'Use 2,000 characters or fewer.'),
  account_id: z.string(),
})

type TransactionFormValues = z.infer<typeof transactionSchema>
type BudgetFormValues = z.infer<typeof budgetSchema>

function initialDates() {
  const today = new Date()
  const endDate = new Date(today.getTime() - today.getTimezoneOffset() * 60_000)
    .toISOString()
    .slice(0, 10)
  const start = new Date(today)
  start.setDate(start.getDate() - 29)
  const startDate = new Date(start.getTime() - start.getTimezoneOffset() * 60_000)
    .toISOString()
    .slice(0, 10)
  return { startDate, endDate }
}

function amountText(amount: number | string): string {
  return String(amount)
}

function dateText(value: string | null): string {
  if (!value) return 'Date unavailable'
  const parsed = new Date(value.includes('T') ? value : `${value.slice(0, 10)}T00:00:00`)
  return Number.isNaN(parsed.getTime())
    ? value
    : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(parsed)
}

function errorText(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.statusCode === 401) return 'Your session has expired. Sign in again to continue.'
    if (error.statusCode === 403) return 'Your account is not authorized to view or change this financial information.'
    return error.message
  }
  return error instanceof Error ? error.message : 'The API request could not be completed.'
}

function Detail({ label, value }: { label: string; value: string | null }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{value || 'Not provided by the API'}</dd>
    </div>
  )
}

function TransactionForm({
  categories,
  accounts,
  disabled,
  onCancel,
  onSubmit,
}: {
  categories: { income: FinanceCategory[]; expense: FinanceCategory[] }
  accounts: FinanceAccount[]
  disabled: boolean
  onCancel: () => void
  onSubmit: (values: TransactionFormValues & { receipt_file?: File }) => void
}) {
  const today = initialDates().endDate
  const [selectedType, setSelectedType] = useState<FinanceTransactionType>('income')
  const [receiptFile, setReceiptFile] = useState<File | null>(null)
  const {
    formState: { errors },
    handleSubmit,
    register,
    setValue,
  } = useForm<TransactionFormValues>({
    resolver: zodResolver(transactionSchema),
    defaultValues: {
      amount: '',
      type: 'income',
      category_id: '',
      date: today,
      account_id: '',
      description: '',
    },
  })
  const typeField = register('type')
  const availableCategories = categories[selectedType]

  return (
    <form className="gatherly-form" noValidate onSubmit={handleSubmit((values) => onSubmit({ ...values, ...(receiptFile ? { receipt_file: receiptFile } : {}) }))}>
      <p className="gatherly-muted">
        Amounts are entered as decimal values. The finance API does not provide currency metadata.
      </p>
      <div className="gatherly-form__grid">
        <Input
          autoComplete="off"
          error={errors.amount?.message}
          id="finance-amount"
          inputMode="decimal"
          label="Amount"
          maxLength={13}
          placeholder="0.00"
          {...register('amount')}
        />
        <Select
          id="finance-type"
          label="Transaction type"
          {...typeField}
          onChange={(event) => {
            typeField.onChange(event)
            setSelectedType(event.target.value as FinanceTransactionType)
            setValue('category_id', '')
          }}
        >
          <option value="income">Income</option>
          <option value="expense">Expense</option>
        </Select>
        <Select
          error={errors.category_id?.message}
          id="finance-category"
          label="Category"
          {...register('category_id')}
        >
          <option value="">Choose category</option>
          {availableCategories.map((category) => (
            <option key={category.category_id} value={category.category_id}>{category.name}</option>
          ))}
        </Select>
        <Input
          error={errors.date?.message}
          id="finance-date"
          label="Transaction date"
          type="date"
          {...register('date')}
        />
        <Select id="finance-account" label="Account" {...register('account_id')}>
          <option value="">Use organization main account</option>
          {accounts.filter((account) => account.status === 'active').map((account) => (
            <option key={account.account_id} value={account.account_id}>{account.account_name}</option>
          ))}
        </Select>
        <label className="form-control gatherly-form__wide" htmlFor="finance-receipt">
          <span>Receipt attachment (optional)</span>
          <input accept="image/jpeg,image/png,image/webp,application/pdf" className="form-control__input" id="finance-receipt" onChange={(event) => {
            const file = event.target.files?.[0] ?? null
            if (file && !['image/jpeg', 'image/png', 'image/webp', 'application/pdf'].includes(file.type)) { setReceiptFile(null); event.target.value = ''; return }
            if (file && file.size > 5 * 1024 * 1024) { setReceiptFile(null); event.target.value = ''; return }
            setReceiptFile(file)
          }} type="file" />
          <small className="gatherly-muted">PDF, JPG, PNG or WebP. Maximum 5 MB. Attachments are stored with this transaction.</small>
          {receiptFile ? <small>{receiptFile.name}</small> : null}
        </label>        <label className="form-control gatherly-form__wide" htmlFor="finance-description">
          <span>Description</span>
          <textarea
            aria-invalid={Boolean(errors.description)}
            className="form-control__input"
            id="finance-description"
            maxLength={2000}
            rows={3}
            {...register('description')}
          />
          {errors.description ? <span className="form-control__error">{errors.description.message}</span> : null}
        </label>
      </div>
      <div className="gatherly-form__actions">
        <Button onClick={onCancel} type="button" variant="secondary">Cancel</Button>
        <Button disabled={disabled || availableCategories.length === 0} type="submit">
          {disabled ? 'Recording...' : 'Record transaction'}
        </Button>
      </div>
    </form>
  )
}

function BudgetForm({
  accounts,
  disabled,
  onCancel,
  onSubmit,
}: {
  accounts: FinanceAccount[]
  disabled: boolean
  onCancel: () => void
  onSubmit: (values: BudgetFormValues) => void
}) {
  const {
    formState: { errors },
    handleSubmit,
    register,
  } = useForm<BudgetFormValues>({
    resolver: zodResolver(budgetSchema),
    defaultValues: { title: '', amount: '', purpose: '', description: '', account_id: '' },
  })

  return (
    <form className="gatherly-form" noValidate onSubmit={handleSubmit(onSubmit)}>
      <p className="gatherly-muted">
        New requests are saved as drafts. Amounts use the APIÃ¢â‚¬â„¢s decimal format; currency is not specified.
      </p>
      <div className="gatherly-form__grid">
        <Input
          autoComplete="off"
          error={errors.title?.message}
          id="budget-title"
          label="Request title"
          maxLength={255}
          {...register('title')}
        />
        <Input
          error={errors.amount?.message}
          id="budget-amount"
          inputMode="decimal"
          label="Amount"
          maxLength={13}
          placeholder="0.00"
          {...register('amount')}
        />
        <Select id="budget-account" label="Finance account" {...register('account_id')}>
          <option value="">No account selected</option>
          {accounts.filter((account) => account.status === 'active').map((account) => (
            <option key={account.account_id} value={account.account_id}>{account.account_name}</option>
          ))}
        </Select>
        <label className="form-control gatherly-form__wide" htmlFor="budget-purpose">
          <span>Purpose</span>
          <textarea
            aria-invalid={Boolean(errors.purpose)}
            className="form-control__input"
            id="budget-purpose"
            rows={3}
            {...register('purpose')}
          />
          {errors.purpose ? <span className="form-control__error">{errors.purpose.message}</span> : null}
        </label>
        <label className="form-control gatherly-form__wide" htmlFor="budget-description">
          <span>Additional description</span>
          <textarea
            aria-invalid={Boolean(errors.description)}
            className="form-control__input"
            id="budget-description"
            maxLength={2000}
            rows={2}
            {...register('description')}
          />
          {errors.description ? <span className="form-control__error">{errors.description.message}</span> : null}
        </label>
      </div>
      <div className="gatherly-form__actions">
        <Button onClick={onCancel} type="button" variant="secondary">Cancel</Button>
        <Button disabled={disabled} type="submit">
          {disabled ? 'Saving...' : 'Save draft'}
        </Button>
      </div>
    </form>
  )
}

export function FinancePage() {
  const queryClient = useQueryClient()
  const { user } = useTenantAuth()
  const role = typeof user?.role === 'string' ? user.role : ''
  const canViewFinance = financeRoles.includes(role)
  const canCreateTransaction = transactionCreateRoles.includes(role)
  const canCreateBudget = budgetCreateRoles.includes(role)
  const canListBudgets = budgetListRoles.includes(role)
  const userId = typeof user?.user_id === 'string' ? user.user_id : ''
  const [dates] = useState(initialDates)
  const [page, setPage] = useState(1)
  const [type, setType] = useState<FinanceTransactionType | ''>('')
  const [accountId, setAccountId] = useState('')
  const [startDate, setStartDate] = useState(dates.startDate)
  const [endDate, setEndDate] = useState(dates.endDate)
  const [reportAccountId, setReportAccountId] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [transactionModalOpen, setTransactionModalOpen] = useState(false)
  const [accountModalOpen, setAccountModalOpen] = useState(false)
  const [accountName, setAccountName] = useState('')
  const [accountType, setAccountType] = useState<FinanceAccountType>('main')
  const [accountOpeningBalance, setAccountOpeningBalance] = useState('0')
  const [budgetModalOpen, setBudgetModalOpen] = useState(false)
  const [selectedTransaction, setSelectedTransaction] = useState<FinanceTransaction | null>(null)
  const [receiptUrl, setReceiptUrl] = useState<string | null>(null)
  const [receiptMimeType, setReceiptMimeType] = useState('')
  const [receiptLoading, setReceiptLoading] = useState(false)
  const [receiptError, setReceiptError] = useState('')
  const [selectedBudget, setSelectedBudget] = useState<BudgetRequest | null>(null)
  const [budgetAction, setBudgetAction] = useState<BudgetRequestAction | null>(null)
  const [budgetActionNote, setBudgetActionNote] = useState('')
  const [notice, setNotice] = useState('')
  const [actionError, setActionError] = useState('')
  const dateRangeValid = isValidDate(startDate) && isValidDate(endDate) && startDate <= endDate

  useEffect(() => () => {
    if (receiptUrl) URL.revokeObjectURL(receiptUrl)
  }, [receiptUrl])

  async function loadTransactionReceipt() {
    if (!selectedTransaction?.has_receipt || receiptLoading) return
    setReceiptLoading(true)
    setReceiptError('')
    setReceiptUrl(null)
    setReceiptMimeType('')
    try {
      const file = await getFinanceReceipt(selectedTransaction.transaction_id)
      setReceiptMimeType(file.type)
      setReceiptUrl(URL.createObjectURL(file))
    } catch (error) {
      setReceiptError(errorText(error))
    } finally {
      setReceiptLoading(false)
    }
  }

  const summaryQuery = useQuery({
    queryKey: [...financeQueryKey, 'summary'],
    queryFn: () => getFinanceSummary(),
    enabled: canViewFinance,
    staleTime: 60_000,
  })
  const categoriesQuery = useQuery({
    queryKey: [...financeQueryKey, 'categories'],
    queryFn: getFinanceCategories,
    enabled: canViewFinance,
    staleTime: 60_000,
  })
  const accountsQuery = useQuery({
    queryKey: [...financeQueryKey, 'accounts'],
    queryFn: getFinanceAccounts,
    enabled: canViewFinance,
    staleTime: 60_000,
  })
  const transactionsQuery = useQuery({
    queryKey: [...financeQueryKey, 'transactions', { page, limit: pageSize, type, accountId }],
    queryFn: () => getFinanceTransactions({ page, limit: pageSize, type, accountId }),
    enabled: canViewFinance,
  })
  const reportQuery = useQuery({
    queryKey: [...financeQueryKey, 'report', startDate, endDate, reportAccountId, categoryId],
    queryFn: () => getFinanceReport({
      startDate,
      endDate,
      accountId: reportAccountId,
      categoryId,
    }),
    enabled: canViewFinance && dateRangeValid,
    staleTime: 30_000,
  })
  const budgetsQuery = useQuery({
    queryKey: budgetRequestQueryKey,
    queryFn: getBudgetRequests,
    enabled: canListBudgets,
    staleTime: 30_000,
  })

  const accountMutation = useMutation({
    mutationFn: createFinanceAccount,
    onSuccess: async () => {
      setAccountModalOpen(false)
      setAccountName('')
      setAccountType('main')
      setAccountOpeningBalance('0')
      setNotice('Finance account created successfully.')
      await queryClient.invalidateQueries({ queryKey: financeQueryKey })
    },
  })
  const transactionMutation = useMutation({
    mutationFn: createFinanceTransaction,
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: financeQueryKey }),
        queryClient.invalidateQueries({ queryKey: [...dashboardQueryKey, 'finance'] }),
      ])
    },
  })
  const budgetCreateMutation = useMutation({
    mutationFn: createBudgetRequest,
    onSuccess: async (created) => {
      setSelectedBudget(created)
      await queryClient.invalidateQueries({ queryKey: budgetRequestQueryKey })
    },
  })
  const budgetActionMutation = useMutation({
    mutationFn: ({ requestId, action, note }: {
      requestId: string
      action: BudgetRequestAction
      note?: string
    }) => updateBudgetRequest(requestId, action, note),
    onSuccess: async (updated) => {
      setSelectedBudget(updated)
      setBudgetAction(null)
      setBudgetActionNote('')
      await queryClient.invalidateQueries({ queryKey: budgetRequestQueryKey })
    },
  })

  async function submitTransaction(values: TransactionFormValues & { receipt_file?: File }) {
    setActionError('')
    setNotice('')
    const input: NewFinanceTransaction = {
      amount: values.amount,
      type: values.type,
      category_id: values.category_id,
      date: values.date,
      ...(values.account_id ? { account_id: values.account_id } : {}),
      ...(values.description.trim() ? { description: values.description.trim() } : {}),
      ...(values.receipt_file ? { receipt_file: values.receipt_file } : {}),
    }
    try {
      const result = await transactionMutation.mutateAsync(input)
      setTransactionModalOpen(false)
      setNotice(`Transaction recorded. Reference: ${result.reference_number}${result.warning ? ` ${result.warning}` : ''}`)
    } catch (error) {
      setActionError(errorText(error))
    }
  }

  async function submitBudget(values: BudgetFormValues) {
    setActionError('')
    setNotice('')
    const input: NewBudgetRequest = {
      title: values.title,
      amount: values.amount,
      purpose: values.purpose,
      ...(values.description.trim() ? { description: values.description.trim() } : {}),
      ...(values.account_id ? { account_id: values.account_id } : {}),
    }
    try {
      await budgetCreateMutation.mutateAsync(input)
      setBudgetModalOpen(false)
      setNotice('Budget request saved as a draft.')
    } catch (error) {
      setActionError(errorText(error))
    }
  }

  async function performBudgetAction(action: BudgetRequestAction, note = '') {
    if (!selectedBudget || budgetActionMutation.isPending) return
    setActionError('')
    setNotice('')
    try {
      const updated = await budgetActionMutation.mutateAsync({
        requestId: selectedBudget.request_id,
        action,
        note,
      })
      setSelectedBudget(updated)
      setNotice(`Budget request ${action === 'submit' ? 'submitted' : action === 'review' ? 'forwarded for approval' : `${action}d`}.`)
    } catch (error) {
      setActionError(errorText(error))
    }
  }

  const categories = categoriesQuery.data ?? { income: [], expense: [] }
  const accounts = accountsQuery.data ?? []

  if (!canViewFinance && !canCreateBudget) {
    return (
      <div className="finance-page">
        <PageHeader title="Finance" description="Financial information is available only to authorized organization roles." />
        <ErrorState
          title="Finance access restricted"
          message="Your current role is not authorized to view financial records or create budget requests."
        />
      </div>
    )
  }

  const currentBudget = selectedBudget
  const canSubmitSelected = Boolean(
    currentBudget &&
    currentBudget.status === 'draft' &&
    userId &&
    currentBudget.requested_by_user_id === userId,
  )
  const canReviewSelected = Boolean(
    currentBudget &&
    ['super_admin', 'fellowship_admin', 'secretary'].includes(role) &&
    ['draft', 'submitted'].includes(currentBudget.status),
  )
  const canFinalizeSelected = Boolean(
    currentBudget &&
    ['super_admin', 'president'].includes(role) &&
    !['approved', 'declined'].includes(currentBudget.status),
  )
  const canViewSelectedBudget = Boolean(
    currentBudget && (
      canListBudgets ||
      (userId && currentBudget.requested_by_user_id === userId)
    ),
  )

  return (
    <div className="finance-page">
      <PageHeader
        title="Finance"
        description={canViewFinance
          ? 'Review organization finance data and record authorized transactions.'
          : 'Create budget requests for your organization.'}
        action={(
          <div className="gatherly-page-actions">
            {canViewFinance ? (
              <Button
                disabled={summaryQuery.isFetching || transactionsQuery.isFetching || reportQuery.isFetching}
                onClick={() => void queryClient.invalidateQueries({ queryKey: financeQueryKey })}
                type="button"
                variant="secondary"
              >
                <RefreshCw aria-hidden="true" size={16} />
                Refresh
              </Button>
            ) : null}
            {canCreateTransaction ? (
              <Button onClick={() => setTransactionModalOpen(true)} type="button">
                <Plus aria-hidden="true" size={16} />
                Record transaction
              </Button>
            ) : null}
            {canCreateBudget ? (
              <Button onClick={() => setBudgetModalOpen(true)} type="button" variant={canCreateTransaction ? 'secondary' : 'primary'}>
                <Plus aria-hidden="true" size={16} />
                New budget request
              </Button>
            ) : null}
          </div>
        )}
      />

      {notice ? <div className="gatherly-notice" role="status">{notice}</div> : null}
      {actionError ? <div className="gatherly-error" role="alert">{actionError}</div> : null}

      {canViewFinance ? (
        <>
          <section aria-label="Finance overview" className="finance-overview-grid">
            {summaryQuery.error ? (
              <div className="card card--padded">
                <ErrorState
                  title={summaryQuery.error instanceof ApiError && summaryQuery.error.statusCode === 403
                    ? 'Finance access restricted'
                    : 'Unable to load finance summary'}
                  message={errorText(summaryQuery.error)}
                  action={<Button onClick={() => void summaryQuery.refetch()} type="button" variant="secondary">Retry</Button>}
                />
              </div>
            ) : summaryQuery.isLoading ? (
              <div className="card card--padded"><LoadingIndicator label="Loading finance summary" /></div>
            ) : summaryQuery.data ? (
              <>
                <article className="card card--padded finance-summary-card">
                  <span><Wallet aria-hidden="true" size={18} /> Recorded income</span>
                  <strong>{amountText(summaryQuery.data.total_income)}</strong>
                  <small>All records returned by the finance summary API</small>
                </article>
                <article className="card card--padded finance-summary-card">
                  <span><Wallet aria-hidden="true" size={18} /> Recorded expenditure</span>
                  <strong>{amountText(summaryQuery.data.total_expense)}</strong>
                  <small>All records returned by the finance summary API</small>
                </article>
                <article className="card card--padded finance-summary-card">
                  <span><Wallet aria-hidden="true" size={18} /> Reported balance</span>
                  <strong>{amountText(summaryQuery.data.balance)}</strong>
                  <small>Balance value supplied by the finance API</small>
                </article>
              </>
            ) : (
              <div className="card card--padded"><p className="gatherly-muted">Finance summary is unavailable.</p></div>
            )}
          </section>
          <p className="gatherly-muted finance-currency-note">
            Currency and locale metadata are not supplied by the finance API. Amounts are shown in the APIÃ¢â‚¬â„¢s returned representation.
          </p>

          <section aria-label="Financial report" className="card card--padded finance-report">
            <div className="gatherly-section-heading">
              <div>
                <h2>Financial report</h2>
                <p>Date, account and category filters are sent to the report endpoint.</p>
              </div>
            </div>
            <div className="finance-filters">
              <Input
                id="finance-report-start"
                label="Start date"
                type="date"
                value={startDate}
                onChange={(event) => setStartDate(event.target.value)}
              />
              <Input
                id="finance-report-end"
                label="End date"
                type="date"
                value={endDate}
                onChange={(event) => setEndDate(event.target.value)}
              />
              <Select
                id="finance-report-account"
                label="Account"
                value={reportAccountId}
                onChange={(event) => setReportAccountId(event.target.value)}
              >
                <option value="">All accounts</option>
                {accounts.map((account) => (
                  <option key={account.account_id} value={account.account_id}>{account.account_name}</option>
                ))}
              </Select>
              <Select
                id="finance-report-category"
                label="Category"
                value={categoryId}
                onChange={(event) => setCategoryId(event.target.value)}
              >
                <option value="">All categories</option>
                {[...categories.income, ...categories.expense].map((category) => (
                  <option key={category.category_id} value={category.category_id}>
                    {category.name} ({category.type})
                  </option>
                ))}
              </Select>
            </div>
            {!dateRangeValid ? (
              <div className="gatherly-error" role="alert">Choose valid dates with the start date on or before the end date.</div>
            ) : reportQuery.error ? (
              <ErrorState
                title={reportQuery.error instanceof ApiError && reportQuery.error.statusCode === 403
                  ? 'Report access restricted'
                  : 'Unable to load financial report'}
                message={errorText(reportQuery.error)}
                action={<Button onClick={() => void reportQuery.refetch()} type="button" variant="secondary">Retry</Button>}
              />
            ) : reportQuery.isLoading ? (
              <LoadingIndicator label="Loading financial report" />
            ) : reportQuery.data ? (
              <>
                <div className="finance-report-summary">
                  <div><span>Report income</span><strong>{amountText(reportQuery.data.total_income)}</strong></div>
                  <div><span>Report expenditure</span><strong>{amountText(reportQuery.data.total_expense)}</strong></div>
                  <div><span>Report balance</span><strong>{amountText(reportQuery.data.balance)}</strong></div>
                </div>
                <p className="gatherly-muted">
                  The report API does not apply a transaction-status filter; figures include the records returned for this period.
                </p>
                <div className="finance-category-breakdown">
                  <CategoryTotals title="Income by category" rows={reportQuery.data.income_by_category} />
                  <CategoryTotals title="Expenditure by category" rows={reportQuery.data.expense_by_category} />
                </div>
              </>
            ) : (
              <p className="gatherly-muted">Report data is unavailable.</p>
            )}
          </section>

          <section aria-label="Finance transactions" className="card card--padded finance-transactions">
            <div className="gatherly-section-heading">
              <div>
                <h2>Transactions</h2>
                <p>Transactions are listed from the tenant finance API. The list supports type, account, and server pagination filters.</p>
              </div>
            </div>
            <div className="finance-filters finance-filters--transactions">
              <Select
                id="finance-transaction-type"
                label="Type"
                value={type}
                onChange={(event) => {
                  setPage(1)
                  setType(event.target.value as FinanceTransactionType | '')
                }}
              >
                <option value="">All types</option>
                <option value="income">Income</option>
                <option value="expense">Expense</option>
              </Select>
              <Select
                id="finance-transaction-account"
                label="Account"
                value={accountId}
                onChange={(event) => {
                  setPage(1)
                  setAccountId(event.target.value)
                }}
              >
                <option value="">All accounts</option>
                {accounts.map((account) => (
                  <option key={account.account_id} value={account.account_id}>{account.account_name}</option>
                ))}
              </Select>
            </div>
            {transactionsQuery.error ? (
              <ErrorState
                title={transactionsQuery.error instanceof ApiError && transactionsQuery.error.statusCode === 403
                  ? 'Transaction access restricted'
                  : 'Unable to load transactions'}
                message={errorText(transactionsQuery.error)}
                action={<Button onClick={() => void transactionsQuery.refetch()} type="button" variant="secondary">Retry</Button>}
              />
            ) : transactionsQuery.isLoading ? (
              <LoadingIndicator label="Loading finance transactions" />
            ) : transactionsQuery.data?.transactions.length ? (
              <>
                <div aria-label="Finance transactions table" className="table-scroll finance-table-wrap" role="region" tabIndex={0}>
                  <table className="table finance-table">
                    <thead>
                      <tr>
                        <th scope="col">Date</th>
                        <th scope="col">Type</th>
                        <th scope="col">Category</th>
                        <th scope="col">Description</th>
                        <th scope="col">Status</th>
                        <th scope="col">Amount</th>
                        <th scope="col"><span className="sr-only">Details</span></th>
                      </tr>
                    </thead>
                    <tbody>
                      {transactionsQuery.data.transactions.map((transaction) => (
                        <tr key={transaction.transaction_id}>
                          <td>{dateText(transaction.transaction_date)}</td>
                          <td><Badge tone={transaction.type === 'income' ? 'brand' : 'warning'}>{transaction.type}</Badge></td>
                          <td>{transaction.category_name ?? findCategoryName(categories, transaction.category_id)}</td>
                          <td>{transaction.description || 'No description'}</td>
                          <td>{transaction.status ? <Badge tone={statusTone(transaction.status)}>{transaction.status}</Badge> : 'Not returned'}</td>
                          <td>{amountText(transaction.amount)}</td>
                          <td>
                            <Button
                              aria-label={`View transaction ${transaction.reference_number ?? transaction.transaction_id}`}
                              onClick={() => {
                                setReceiptUrl(null)
                                setReceiptMimeType('')
                                setReceiptError('')
                                setSelectedTransaction(transaction)
                              }}
                              size="small"
                              type="button"
                              variant="ghost"
                            >
                              <Eye aria-hidden="true" size={16} />
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div aria-label="Finance transaction pagination" className="gatherly-pagination">
                  <span>
                    Showing page {transactionsQuery.data.pagination.page} of {transactionsQuery.data.pagination.pages}
                    {' '}({transactionsQuery.data.pagination.total} transactions)
                  </span>
                  <div>
                    <Button
                      disabled={page <= 1 || transactionsQuery.isFetching}
                      onClick={() => setPage((current) => Math.max(1, current - 1))}
                      type="button"
                      variant="secondary"
                    >
                      <ChevronLeft aria-hidden="true" size={16} /> Previous
                    </Button>
                    <Button
                      disabled={page >= transactionsQuery.data.pagination.pages || transactionsQuery.isFetching}
                      onClick={() => setPage((current) => current + 1)}
                      type="button"
                      variant="secondary"
                    >
                      Next <ChevronRight aria-hidden="true" size={16} />
                    </Button>
                  </div>
                </div>
              </>
            ) : transactionsQuery.data ? (
              <EmptyState title="No transactions found" description="The finance API returned no records for these filters." />
            ) : null}
          </section>

          <section aria-label="Finance accounts" className="card card--padded finance-accounts">
            <div className="gatherly-section-heading">
              <div>
                <h2>Finance accounts</h2>
                <p>Manage your chart of accounts and opening balances.</p>
              </div>
              <Button onClick={() => setAccountModalOpen(true)} type="button"><Plus aria-hidden="true" size={16} /> Create account</Button>
            </div>
            {accountsQuery.error ? (
              <ErrorState
                title="Unable to load finance accounts"
                message={errorText(accountsQuery.error)}
                action={<Button onClick={() => void accountsQuery.refetch()} type="button" variant="secondary">Retry</Button>}
              />
            ) : accountsQuery.isLoading ? (
              <LoadingIndicator label="Loading finance accounts" />
            ) : accounts.length ? (
              <ul className="finance-account-list">
                {accounts.map((account) => (
                  <li key={account.account_id}>
                    <div><strong>{account.account_name}</strong><span>{account.account_type}</span></div>
                    <Badge tone={account.status === 'active' ? 'brand' : 'neutral'}>{account.status}</Badge>
                    <span>{amountText(account.current_balance)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState title="No finance accounts" description="The account endpoint returned no records." />
            )}
          </section>
        </>
      ) : null}

      {canCreateBudget ? (
        <section aria-label="Budget requests" className="card card--padded finance-budgets">
          <div className="gatherly-section-heading">
            <div>
              <h2>Budget requests</h2>
              <p>Requests follow the backendÃ¢â‚¬â„¢s draft, submission, review, and approval workflow.</p>
            </div>
            <Button onClick={() => setBudgetModalOpen(true)} type="button" variant="secondary">
              <Plus aria-hidden="true" size={16} /> New request
            </Button>
          </div>
          {canListBudgets ? (
            budgetsQuery.error ? (
              <ErrorState
                title="Unable to load budget requests"
                message={errorText(budgetsQuery.error)}
                action={<Button onClick={() => void budgetsQuery.refetch()} type="button" variant="secondary">Retry</Button>}
              />
            ) : budgetsQuery.isLoading ? (
              <LoadingIndicator label="Loading budget requests" />
            ) : budgetsQuery.data?.length ? (
              <ul className="finance-budget-list">
                {budgetsQuery.data.map((request) => (
                  <li key={request.request_id}>
                    <div>
                      <strong>{request.title}</strong>
                      <span>{request.current_stage.replaceAll('_', ' ')}</span>
                    </div>
                    <Badge tone={budgetStatusTone(request.status)}>{request.status.replaceAll('_', ' ')}</Badge>
                    <strong>{amountText(request.amount)}</strong>
                    <Button
                      onClick={() => setSelectedBudget(request)}
                      type="button"
                      variant="secondary"
                    >
                      View request
                    </Button>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState title="No budget requests" description="The budget request API returned an empty list." />
            )
          ) : (
            <p className="gatherly-muted">
              Budget request history is not shown for this role because the backend list endpoint returns every tenant request without a requester filter.
              A newly created request can still be submitted from its confirmation.
            </p>
          )}
        </section>
      ) : null}

      {canViewSelectedBudget && currentBudget ? (
        <section aria-label="Budget request details" className="card card--padded finance-budget-detail">
          <div className="gatherly-section-heading">
            <div><h2>{currentBudget.title}</h2><p>Budget request details returned by the API.</p></div>
            <Badge tone={budgetStatusTone(currentBudget.status)}>{currentBudget.status.replaceAll('_', ' ')}</Badge>
          </div>
          <dl className="finance-detail-grid">
            <Detail label="Amount" value={amountText(currentBudget.amount)} />
            <Detail label="Current stage" value={currentBudget.current_stage.replaceAll('_', ' ')} />
            <Detail label="Purpose" value={currentBudget.purpose} />
            <Detail label="Description" value={currentBudget.description} />
            <Detail label="Review comment" value={currentBudget.review_comment} />
            <Detail label="Approval comment" value={currentBudget.approval_comment} />
            <Detail label="Decline reason" value={currentBudget.decline_reason} />
          </dl>
          <div className="gatherly-page-actions">
            {canSubmitSelected ? (
              <Button
                disabled={budgetActionMutation.isPending}
                onClick={() => void performBudgetAction('submit')}
                type="button"
                variant="secondary"
              >
                {budgetActionMutation.isPending ? 'SubmittingÃ¢â‚¬Â¦' : 'Submit for review'}
              </Button>
            ) : null}
            {canReviewSelected ? (
              <Button
                disabled={budgetActionMutation.isPending}
                onClick={() => {
                  setBudgetActionNote('')
                  setBudgetAction('review')
                }}
                type="button"
                variant="secondary"
              >
                Forward for approval
              </Button>
            ) : null}
            {canFinalizeSelected ? (
              <>
                <Button
                  disabled={budgetActionMutation.isPending}
                  onClick={() => setBudgetAction('approve')}
                  type="button"
                >
                  Approve
                </Button>
                <Button
                  disabled={budgetActionMutation.isPending}
                  onClick={() => setBudgetAction('decline')}
                  type="button"
                  variant="danger"
                >
                  Decline
                </Button>
              </>
            ) : null}
          </div>
        </section>
      ) : null}

      <Modal onClose={() => { if (!accountMutation.isPending) setAccountModalOpen(false) }} open={accountModalOpen} title="Create finance account">
        <form className="gatherly-form" onSubmit={(event) => { event.preventDefault(); accountMutation.mutate({ account_name: accountName, account_type: accountType, opening_balance: accountOpeningBalance }) }}>
          <p className="gatherly-muted">Create an account in your organization chart of accounts. Use an opening balance only when this account already holds funds.</p>
          <Input id="finance-account-name" label="Account name" required value={accountName} onChange={(event) => setAccountName(event.target.value)} />
          <Select id="finance-account-type" label="Account type" value={accountType} onChange={(event) => setAccountType(event.target.value as FinanceAccountType)}><option value="main">Main account</option><option value="unit">Unit account</option><option value="sub_account">Sub-account</option></Select>
          <Input id="finance-account-opening-balance" label="Opening balance" inputMode="decimal" value={accountOpeningBalance} onChange={(event) => setAccountOpeningBalance(event.target.value)} />
          {accountMutation.error ? <div className="gatherly-error" role="alert">{errorText(accountMutation.error)}</div> : null}
          <div className="gatherly-form__actions"><Button onClick={() => setAccountModalOpen(false)} type="button" variant="secondary">Cancel</Button><Button disabled={accountMutation.isPending || !accountName.trim()} type="submit">{accountMutation.isPending ? 'Creatingâ€¦' : 'Create account'}</Button></div>
        </form>
      </Modal>
      <Modal
        onClose={() => {
          if (!transactionMutation.isPending) setTransactionModalOpen(false)
        }}
        open={transactionModalOpen}
        title="Record finance transaction"
      >
        {categoriesQuery.error ? (
          <ErrorState
            title="Unable to load transaction categories"
            message={errorText(categoriesQuery.error)}
            action={<Button onClick={() => void categoriesQuery.refetch()} type="button" variant="secondary">Retry categories</Button>}
          />
        ) : categoriesQuery.isLoading ? (
          <LoadingIndicator label="Loading finance categories" />
        ) : (
          <>
            {accountsQuery.error ? (
              <div className="gatherly-error" role="alert">
                Accounts could not be loaded. Recording may still use the organization main account.
                <Button onClick={() => void accountsQuery.refetch()} type="button" variant="secondary">Retry accounts</Button>
              </div>
            ) : null}
            <TransactionForm
              accounts={accounts}
              categories={categories}
              disabled={transactionMutation.isPending}
              onCancel={() => {
                if (!transactionMutation.isPending) setTransactionModalOpen(false)
              }}
              onSubmit={(values) => void submitTransaction(values)}
            />
            {categories.income.length + categories.expense.length === 0 ? (
              <p className="gatherly-muted">No active finance categories are available; a transaction cannot be recorded.</p>
            ) : null}
          </>
        )}
      </Modal>

      <Modal
        onClose={() => {
          if (!budgetCreateMutation.isPending) setBudgetModalOpen(false)
        }}
        open={budgetModalOpen}
        title="Create budget request"
      >
        <BudgetForm
          accounts={accounts}
          disabled={budgetCreateMutation.isPending}
          onCancel={() => {
            if (!budgetCreateMutation.isPending) setBudgetModalOpen(false)
          }}
          onSubmit={(values) => void submitBudget(values)}
        />
      </Modal>

      <Modal
        onClose={() => {
          setSelectedTransaction(null)
          setReceiptUrl(null)
          setReceiptError('')
        }}
        open={Boolean(selectedTransaction)}
        title="Finance transaction details"
      >
        {selectedTransaction ? (
          <dl className="finance-detail-grid">
            <Detail label="Transaction reference" value={selectedTransaction.reference_number} />
            <Detail label="Transaction ID" value={selectedTransaction.transaction_id} />
            <Detail label="Type" value={selectedTransaction.type} />
            <Detail label="Amount" value={amountText(selectedTransaction.amount)} />
            <Detail label="Date" value={dateText(selectedTransaction.transaction_date)} />
            <Detail label="Category" value={selectedTransaction.category_name ?? findCategoryName(categories, selectedTransaction.category_id)} />
            <Detail label="Account" value={selectedTransaction.account_name ?? findAccountName(accounts, selectedTransaction.account_id)} />
            <Detail label="Status" value={selectedTransaction.status} />
            <Detail label="Description" value={selectedTransaction.description} />
          </dl>
        ) : null}
        {selectedTransaction?.has_receipt ? (
          <section aria-label="Transaction receipt" className="finance-receipt-preview">
            <h3>Attached receipt</h3>
            {!receiptUrl ? (
              <Button disabled={receiptLoading} onClick={() => void loadTransactionReceipt()} type="button" variant="secondary">
                {receiptLoading ? 'Loading receipt…' : 'View receipt'}
              </Button>
            ) : receiptMimeType === 'application/pdf' ? (
              <iframe title="Transaction receipt PDF" src={receiptUrl} className="finance-receipt-preview__document" />
            ) : (
              <img alt="Transaction receipt" src={receiptUrl} className="finance-receipt-preview__image" />
            )}
            {receiptUrl ? <p><a href={receiptUrl} target="_blank" rel="noreferrer">Open receipt in a new tab</a></p> : null}
            {receiptError ? <div role="alert" className="gatherly-error">{receiptError}</div> : null}
          </section>
        ) : selectedTransaction ? (
          <p className="gatherly-muted">No receipt is attached to this transaction.</p>
        ) : null}
      </Modal>

      <Modal
        onClose={() => setBudgetAction(null)}
        open={Boolean(budgetAction)}
        title={
          budgetAction === 'approve'
            ? 'Approve budget request?'
            : budgetAction === 'decline'
              ? 'Decline budget request?'
              : 'Forward budget request?'
        }
      >
        <p className="gatherly-muted">
          This action updates the budget request status through the finance API.
        </p>
        <label className="form-control" htmlFor="budget-action-note">
          <span>{budgetAction === 'decline' ? 'Reason (optional)' : 'Comment (optional)'}</span>
          <textarea
            className="form-control__input"
            id="budget-action-note"
            onChange={(event) => setBudgetActionNote(event.target.value)}
            rows={3}
            value={budgetActionNote}
          />
        </label>
        <div className="gatherly-form__actions">
          <Button onClick={() => setBudgetAction(null)} type="button" variant="secondary">Cancel</Button>
          <Button
            disabled={budgetActionMutation.isPending}
            onClick={() => {
              if (budgetAction) void performBudgetAction(budgetAction, budgetActionNote)
            }}
            type="button"
            variant={budgetAction === 'decline' ? 'danger' : 'primary'}
          >
            {budgetActionMutation.isPending
              ? 'UpdatingÃ¢â‚¬Â¦'
              : budgetAction === 'approve'
                ? 'Confirm approval'
                : budgetAction === 'decline'
                  ? 'Confirm decline'
                  : 'Forward for approval'}
          </Button>
        </div>
      </Modal>
    </div>
  )
}

function CategoryTotals({ title, rows }: {
  title: string
  rows: { category_name: string | null; total: number | string }[]
}) {
  return (
    <div>
      <h3>{title}</h3>
      {rows.length ? (
        <ul className="finance-category-list">
          {rows.map((row, index) => (
            <li key={`${row.category_name ?? 'category'}-${index}`}>
              <span>{row.category_name ?? 'Category name not returned'}</span>
              <strong>{amountText(row.total)}</strong>
            </li>
          ))}
        </ul>
      ) : (
        <p className="gatherly-muted">No category totals returned for this report.</p>
      )}
    </div>
  )
}

function findCategoryName(
  categories: { income: FinanceCategory[]; expense: FinanceCategory[] },
  categoryId: string | null,
): string {
  if (!categoryId) return 'Category not returned'
  return [...categories.income, ...categories.expense]
    .find((category) => category.category_id === categoryId)?.name ?? 'Category name unavailable'
}

function findAccountName(accounts: FinanceAccount[], accountId: string | null): string {
  if (!accountId) return 'Account not returned'
  return accounts.find((account) => account.account_id === accountId)?.account_name ?? 'Account name unavailable'
}

function statusTone(status: string): 'brand' | 'neutral' | 'warning' {
  if (status === 'completed' || status === 'income') return 'brand'
  if (status === 'pending') return 'warning'
  return 'neutral'
}

function budgetStatusTone(status: string): 'brand' | 'neutral' | 'warning' | 'danger' {
  if (status === 'approved' || status === 'completed') return 'brand'
  if (status === 'declined') return 'danger'
  if (status === 'submitted' || status === 'under_review') return 'warning'
  return 'neutral'
}

