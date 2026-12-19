import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useEffect } from 'react'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { TenantAuthProvider, useTenantAuth } from '../../shared/auth/AuthProviders'
import { createTenantTestUser } from '../../test/tenant-user'
import { platformTokenStore, tenantTokenStore } from '../../shared/auth/token-store'
import {
  createBudgetRequest,
  createFinanceTransaction,
  getBudgetRequests,
  getFinanceAccounts,
  getFinanceCategories,
  getFinanceReport,
  getFinanceReceipt,
  getFinanceSummary,
  getFinanceTransactions,
  updateBudgetRequest,
  type BudgetRequest,
  type FinanceAccount,
  type FinanceCategory,
  type FinanceReport,
  type FinanceSummary,
  type FinanceTransaction,
} from './finance-api'
import { FinancePage } from './FinancePage'

vi.mock('./finance-api', () => ({
  budgetRequestQueryKey: ['tenant-budget-requests'],
  createBudgetRequest: vi.fn(),
  createFinanceAccount: vi.fn(),
  createFinanceTransaction: vi.fn(),
  financeQueryKey: ['tenant-finance'],
  getBudgetRequests: vi.fn(),
  getFinanceAccounts: vi.fn(),
  getFinanceCategories: vi.fn(),
  getFinanceReport: vi.fn(),
  getFinanceReceipt: vi.fn(),
  getFinanceSummary: vi.fn(),
  getFinanceTransactions: vi.fn(),
  updateBudgetRequest: vi.fn(),
}))

const category: FinanceCategory = {
  category_id: 'category-1',
  name: 'Offering',
  type: 'income',
  description: null,
  status: 'active',
  is_default: true,
}

const expenseCategory: FinanceCategory = {
  ...category,
  category_id: 'category-2',
  name: 'Utilities',
  type: 'expense',
  is_default: false,
}

const account: FinanceAccount = {
  account_id: 'account-1',
  account_name: 'Main account',
  account_type: 'main',
  opening_balance: '0.00',
  current_balance: '72500.10',
  status: 'active',
  department_id: null,
}

const transaction: FinanceTransaction = {
  transaction_id: 'transaction-1',
  type: 'income',
  amount: '72500.10',
  category_id: 'category-1',
  category_name: 'Offering',
  account_id: 'account-1',
  account_name: 'Main account',
  transaction_date: '2026-10-12',
  description: 'Sunday offering',
  reference_number: 'GTH-20261012-ABC123',
  status: 'completed',
}

const summary: FinanceSummary = {
  total_income: '72500.10',
  total_expense: '5000.00',
  balance: '67500.10',
}

const report: FinanceReport = {
  start_date: '2026-10-01',
  end_date: '2026-10-31',
  total_income: '72500.10',
  total_expense: '5000.00',
  balance: '67500.10',
  income_by_category: [{ category_name: 'Offering', total: '72500.10' }],
  expense_by_category: [],
  transactions: [transaction],
  account_breakdown: [account],
}

const budgetRequest: BudgetRequest = {
  request_id: 'request-1',
  requested_by_user_id: 'user-1',
  title: 'Sound system',
  amount: '5000.00',
  purpose: 'Replace damaged equipment',
  description: null,
  status: 'draft',
  current_stage: 'unit_head',
  department_id: null,
  account_id: null,
  review_comment: null,
  approval_comment: null,
  decline_reason: null,
  created_at: '2026-10-12 10:00:00',
  updated_at: '2026-10-12 10:00:00',
}

function renderFinance(role = 'super_admin', path = '/app/finance') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  const router = createMemoryRouter(
    [{ path: '/app/finance', element: <FinancePage /> }],
    { initialEntries: [path] },
  )
  return render(
    <QueryClientProvider client={queryClient}>
      <TenantAuthProvider>
        <SetTenantUser role={role} />
        <RouterProvider router={router} />
      </TenantAuthProvider>
    </QueryClientProvider>,
  )
}

function SetTenantUser({ role }: { role: string }) {
  const { setUser } = useTenantAuth()
  useEffect(() => setUser(createTenantTestUser(role, { user_id: 'user-1' })), [role, setUser])
  return null
}

function setFinanceResponses() {
  vi.mocked(getFinanceSummary).mockResolvedValue(summary)
  vi.mocked(getFinanceCategories).mockResolvedValue({
    income: [category],
    expense: [expenseCategory],
  })
  vi.mocked(getFinanceAccounts).mockResolvedValue([account])
  vi.mocked(getFinanceTransactions).mockResolvedValue({
    transactions: [transaction],
    pagination: { page: 1, limit: 25, total: 1, pages: 1 },
  })
  vi.mocked(getFinanceReport).mockResolvedValue(report)
  vi.mocked(getBudgetRequests).mockResolvedValue([])
  vi.mocked(createFinanceTransaction).mockResolvedValue({
    account_id: 'account-1',
    reference_number: 'GTH-20261012-NEW123',
    warning: null,
  })
  vi.mocked(createBudgetRequest).mockResolvedValue(budgetRequest)
  vi.mocked(updateBudgetRequest).mockResolvedValue({
    ...budgetRequest,
    status: 'submitted',
    current_stage: 'secretary',
  })
}

afterEach(() => {
  vi.clearAllMocks()
  vi.unstubAllGlobals()
  tenantTokenStore.clear()
  platformTokenStore.clear()
})

describe('finance management', () => {
  it('renders real finance values and sends date and transaction filters to the API', async () => {
    setFinanceResponses()
    const user = userEvent.setup()
    renderFinance()

    expect(await screen.findAllByText('67500.10')).toHaveLength(2)
    expect(screen.getByText('Sunday offering')).toBeInTheDocument()
    expect(screen.getAllByText('Offering').length).toBeGreaterThan(1)

    fireEvent.change(screen.getByLabelText('Start date'), { target: { value: '2026-10-01' } })
    fireEvent.change(screen.getByLabelText('End date'), { target: { value: '2026-10-31' } })
    await waitFor(() => {
      expect(getFinanceReport).toHaveBeenLastCalledWith({
        startDate: '2026-10-01',
        endDate: '2026-10-31',
        accountId: '',
        categoryId: '',
      })
    })

    await user.selectOptions(screen.getByLabelText('Type'), 'income')
    await waitFor(() => {
      expect(getFinanceTransactions).toHaveBeenLastCalledWith({
        page: 1,
        limit: 25,
        type: 'income',
        accountId: '',
      })
    })
  })

  it('shows an empty state for an empty transaction result', async () => {
    setFinanceResponses()
    vi.mocked(getFinanceTransactions).mockResolvedValue({
      transactions: [],
      pagination: { page: 1, limit: 25, total: 0, pages: 1 },
    })
    renderFinance()

    expect(await screen.findByText('No transactions found')).toBeInTheDocument()
  })

  it('validates transaction entry and prevents duplicate submissions', async () => {
    setFinanceResponses()
    let finishCreate: ((result: {
      account_id: string
      reference_number: string
      warning: null
    }) => void) | undefined
    vi.mocked(createFinanceTransaction).mockImplementation(() => new Promise((resolve) => {
      finishCreate = resolve
    }))
    const user = userEvent.setup()
    renderFinance()

    await user.click(await screen.findByRole('button', { name: 'Record transaction' }))
    const form = within(screen.getByRole('dialog'))
    await user.click(form.getByRole('button', { name: 'Record transaction' }))
    expect(await form.findByText('Enter an amount greater than zero with up to two decimal places.')).toBeInTheDocument()
    expect(createFinanceTransaction).not.toHaveBeenCalled()

    await user.type(form.getByLabelText(/Amount/), '1250.10')
    await user.selectOptions(form.getByLabelText(/Category/), 'category-1')
    await user.selectOptions(form.getByLabelText(/Account/), 'account-1')
    const receipt = new File(['receipt proof'], 'offering-receipt.pdf', { type: 'application/pdf' })
    await user.upload(form.getByLabelText(/Receipt attachment/), receipt)
    await user.click(form.getByRole('button', { name: 'Record transaction' }))
    expect(await form.findByRole('button', { name: 'Recording...' })).toBeDisabled()
    expect(createFinanceTransaction).toHaveBeenCalledTimes(1)
    expect(vi.mocked(createFinanceTransaction).mock.calls[0]?.[0]).toMatchObject({
      amount: '1250.10',
      type: 'income',
      category_id: 'category-1',
      account_id: 'account-1',
      receipt_file: receipt,
    })

    finishCreate?.({
      account_id: 'account-1',
      reference_number: 'GTH-20261012-NEW123',
      warning: null,
    })
    expect(await screen.findByRole('status')).toHaveTextContent('GTH-20261012-NEW123')
  })

  it('retrieves and previews an attached transaction receipt only when requested', async () => {
    setFinanceResponses()
    const transactionWithReceipt = { ...transaction, has_receipt: true }
    vi.mocked(getFinanceTransactions).mockResolvedValue({
      transactions: [transactionWithReceipt],
      pagination: { page: 1, limit: 25, total: 1, pages: 1 },
    })
    const receipt = new Blob(['%PDF-1.7 receipt'], { type: 'application/pdf' })
    vi.mocked(getFinanceReceipt).mockResolvedValue(receipt)
    const createObjectURL = vi.fn(() => 'blob:receipt-preview')
    const revokeObjectURL = vi.fn()
    vi.stubGlobal('URL', { createObjectURL, revokeObjectURL })
    const user = userEvent.setup()
    renderFinance()

    await user.click(await screen.findByRole('button', { name: 'View transaction GTH-20261012-ABC123' }))
    const dialog = within(screen.getByRole('dialog'))
    expect(getFinanceReceipt).not.toHaveBeenCalled()
    await user.click(dialog.getByRole('button', { name: 'View receipt' }))

    const preview = await dialog.findByTitle('Transaction receipt PDF')
    expect(preview).toHaveAttribute('src', 'blob:receipt-preview')
    expect(getFinanceReceipt).toHaveBeenCalledWith('transaction-1')
    expect(createObjectURL).toHaveBeenCalledWith(receipt)
    expect(dialog.getByRole('link', { name: 'Open receipt in a new tab' })).toHaveAttribute(
      'href',
      'blob:receipt-preview',
    )
  })

  it('does not request finance data or tenant-wide budget history for a creator-only role', async () => {
    setFinanceResponses()
    const user = userEvent.setup()
    renderFinance('unit_head')

    expect(await screen.findByRole('heading', { name: 'Finance' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'New budget request' }))
    const form = within(screen.getByRole('dialog'))
    await user.type(form.getByLabelText('Request title'), 'Sound system')
    await user.type(form.getByLabelText('Amount'), '5000.00')
    await user.type(form.getByLabelText('Purpose'), 'Replace damaged equipment')
    await user.click(form.getByRole('button', { name: 'Save draft' }))

    expect(await screen.findByRole('status')).toHaveTextContent('saved as a draft')
    expect(vi.mocked(createBudgetRequest).mock.calls[0]?.[0]).toEqual({
      title: 'Sound system',
      amount: '5000.00',
      purpose: 'Replace damaged equipment',
    })
    expect(getBudgetRequests).not.toHaveBeenCalled()
    expect(getFinanceSummary).not.toHaveBeenCalled()
    expect(getFinanceCategories).not.toHaveBeenCalled()
    expect(getFinanceAccounts).not.toHaveBeenCalled()
    expect(getFinanceTransactions).not.toHaveBeenCalled()
    expect(getFinanceReport).not.toHaveBeenCalled()
    expect(screen.getByRole('heading', { name: 'Sound system' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Submit for review' }))
    await waitFor(() => {
      expect(updateBudgetRequest).toHaveBeenCalledWith('request-1', 'submit', '')
    })
    expect(screen.getByRole('status')).toHaveTextContent('submitted')
  })

  it('hides financial records from unauthorized roles without issuing finance requests', async () => {
    setFinanceResponses()
    renderFinance('member')

    expect(await screen.findByRole('heading', { name: 'Finance' })).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('Finance access restricted')
    expect(getFinanceSummary).not.toHaveBeenCalled()
    expect(getFinanceCategories).not.toHaveBeenCalled()
    expect(getFinanceAccounts).not.toHaveBeenCalled()
    expect(getFinanceTransactions).not.toHaveBeenCalled()
    expect(getFinanceReport).not.toHaveBeenCalled()
  })

  it('displays API errors and allows retry without hiding available summary data', async () => {
    setFinanceResponses()
    vi.mocked(getFinanceTransactions)
      .mockRejectedValueOnce(new Error('Ledger temporarily unavailable'))
      .mockResolvedValueOnce({
        transactions: [],
        pagination: { page: 1, limit: 25, total: 0, pages: 1 },
      })
    const user = userEvent.setup()
    renderFinance()

    expect(await screen.findAllByText('67500.10')).toHaveLength(2)
    expect(await screen.findByText('Ledger temporarily unavailable')).toBeInTheDocument()
    const transactionSection = screen.getByRole('region', { name: 'Finance transactions' })
    await user.click(within(transactionSection).getByRole('button', { name: 'Retry' }))
    expect(await within(transactionSection).findByText('No transactions found')).toBeInTheDocument()
  })
})

