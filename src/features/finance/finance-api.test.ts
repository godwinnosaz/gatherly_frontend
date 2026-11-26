import type { AxiosResponse } from 'axios'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { apiClient, scopedRequestHeaders } from '../../shared/api/api-client'
import {
  createBudgetRequest,
  createFinanceTransaction,
  getFinanceAccounts,
  getFinanceCategories,
  getFinanceReport,
  getFinanceReceipt,
  getFinanceSummary,
  getFinanceTransactions,
  updateBudgetRequest,
} from './finance-api'

const transaction = {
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

const account = {
  account_id: 'account-1',
  account_name: 'Main account',
  account_type: 'main',
  opening_balance: '0.00',
  current_balance: '72500.10',
  status: 'active',
  department_id: null,
}

const budget = {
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

afterEach(() => {
  vi.restoreAllMocks()
})

describe('finance API contracts', () => {
  it('uses the authorized summary endpoint and preserves decimal values', async () => {
    const request = vi.spyOn(apiClient, 'get').mockResolvedValue({
      data: {
        status: true,
        data: {
          total_income: '72500.10',
          total_expense: 5000,
          balance: '67500.10',
          recent_transactions: [transaction],
          account_summary: [account],
          branch_id: null,
        },
      },
    } as AxiosResponse)

    await expect(getFinanceSummary()).resolves.toMatchObject({
      total_income: '72500.10',
      total_expense: 5000,
      balance: '67500.10',
      recent_transactions: [{ amount: '72500.10' }],
      account_summary: [{ current_balance: '72500.10' }],
    })
    expect(request).toHaveBeenCalledWith('/finance/summary', {
      headers: scopedRequestHeaders('tenant'),
    })
  })

  it('requests tenant categories and finance accounts using their actual payload shapes', async () => {
    const request = vi.spyOn(apiClient, 'get')
      .mockResolvedValueOnce({
        data: {
          status: true,
          data: {
            income: [{
              category_id: 'category-1',
              name: 'Offering',
              type: 'income',
              description: null,
              status: 'active',
              is_default: 1,
            }],
            expense: [],
          },
        },
      } as AxiosResponse)
      .mockResolvedValueOnce({ data: { status: true, data: [account] } } as AxiosResponse)

    await expect(getFinanceCategories()).resolves.toMatchObject({
      income: [{ category_id: 'category-1', name: 'Offering', is_default: true }],
      expense: [],
    })
    await expect(getFinanceAccounts()).resolves.toMatchObject([
      { account_id: 'account-1', current_balance: '72500.10' },
    ])
    expect(request).toHaveBeenNthCalledWith(1, '/finance/categories', {
      headers: scopedRequestHeaders('tenant'),
    })
    expect(request).toHaveBeenNthCalledWith(2, '/finance/accounts', {
      headers: scopedRequestHeaders('tenant'),
    })
  })

  it('applies server-supported type/account pagination filters', async () => {
    const request = vi.spyOn(apiClient, 'get').mockResolvedValue({
      data: {
        status: true,
        data: [transaction],
        pagination: { page: 2, limit: 25, total: 26, pages: 2 },
      },
    } as AxiosResponse)

    await expect(getFinanceTransactions({
      page: 2,
      limit: 25,
      type: 'income',
      accountId: 'account-1',
    })).resolves.toMatchObject({
      transactions: [{ transaction_id: 'transaction-1', amount: '72500.10' }],
      pagination: { page: 2, total: 26, pages: 2 },
    })
    expect(request).toHaveBeenCalledWith('/finance/transactions', {
      headers: scopedRequestHeaders('tenant'),
      params: { page: 2, limit: 25, type: 'income', account_id: 'account-1' },
    })
  })

  it('sends date/account/category report filters and retains server financial totals', async () => {
    const request = vi.spyOn(apiClient, 'get').mockResolvedValue({
      data: {
        status: true,
        data: {
          start_date: '2026-10-01',
          end_date: '2026-10-31',
          total_income: '72500.10',
          total_expense: '5000.00',
          balance: '67500.10',
          income_by_category: [{ category_name: 'Offering', total: '72500.10' }],
          expense_by_category: [],
          transactions: [transaction],
          account_breakdown: [account],
        },
      },
    } as AxiosResponse)

    await expect(getFinanceReport({
      startDate: '2026-10-01',
      endDate: '2026-10-31',
      accountId: 'account-1',
      categoryId: 'category-1',
    })).resolves.toMatchObject({
      total_income: '72500.10',
      balance: '67500.10',
      income_by_category: [{ total: '72500.10' }],
      transactions: [{ transaction_id: 'transaction-1' }],
    })
    expect(request).toHaveBeenCalledWith('/reports/finance', {
      headers: scopedRequestHeaders('tenant'),
      params: {
        start_date: '2026-10-01',
        end_date: '2026-10-31',
        account_id: 'account-1',
        category_id: 'category-1',
      },
    })
  })

  it('sends an explicitly selected accessible branch in the finance report scope header', async () => {
    const request = vi.spyOn(apiClient, 'get').mockResolvedValue({
      data: {
        status: true,
        data: {
          start_date: '2026-10-01',
          end_date: '2026-10-31',
          total_income: '0',
          total_expense: '0',
          balance: '0',
          income_by_category: [],
          expense_by_category: [],
          transactions: [],
          account_breakdown: [],
        },
      },
    } as AxiosResponse)

    await getFinanceReport({
      startDate: '2026-10-01',
      endDate: '2026-10-31',
      accountId: '',
      categoryId: '',
      branchId: 'branch-1',
    })

    expect(request).toHaveBeenCalledWith('/reports/finance', {
      headers: scopedRequestHeaders('tenant', 'branch-1'),
      params: { start_date: '2026-10-01', end_date: '2026-10-31' },
    })
  })

  it('records a decimal amount through the locally routable create action', async () => {
    const request = vi.spyOn(apiClient, 'post').mockResolvedValue({
      data: {
        status: true,
        data: {
          account_id: 'account-1',
          reference_number: 'GTH-20261012-ABC123',
          warning: null,
        },
      },
    } as AxiosResponse)

    await expect(createFinanceTransaction({
      amount: '1250.10',
      type: 'income',
      category_id: 'category-1',
      date: '2026-10-12',
      account_id: 'account-1',
      description: 'Sunday offering',
    })).resolves.toEqual({
      account_id: 'account-1',
      reference_number: 'GTH-20261012-ABC123',
      warning: null,
    })
    expect(request).toHaveBeenCalledWith('/finance/createTransaction', {
      amount: '1250.10',
      type: 'income',
      category_id: 'category-1',
      date: '2026-10-12',
      account_id: 'account-1',
      description: 'Sunday offering',
    }, { headers: scopedRequestHeaders('tenant') })
  })

  it('retrieves an attached receipt through the authenticated tenant endpoint', async () => {
    const receipt = new Blob(['%PDF-1.7'], { type: 'application/pdf' })
    const request = vi.spyOn(apiClient, 'get').mockResolvedValue({ data: receipt } as AxiosResponse)

    await expect(getFinanceReceipt('transaction/1')).resolves.toBe(receipt)
    expect(request).toHaveBeenCalledWith('/finance/receipt/transaction%2F1', {
      headers: scopedRequestHeaders('tenant'),
      responseType: 'blob',
    })
  })

  it('creates budget drafts and submits role-controlled workflow actions', async () => {
    const request = vi.spyOn(apiClient, 'post')
      .mockResolvedValueOnce({ data: { status: true, data: budget } } as AxiosResponse)
      .mockResolvedValueOnce({
        data: { status: true, data: { ...budget, status: 'submitted', current_stage: 'secretary' } },
      } as AxiosResponse)

    await expect(createBudgetRequest({
      title: ' Sound system ',
      amount: '5000.00',
      purpose: ' Replace damaged equipment ',
    })).resolves.toMatchObject({ request_id: 'request-1', status: 'draft' })
    await expect(updateBudgetRequest('request/1', 'submit')).resolves.toMatchObject({
      status: 'submitted',
      current_stage: 'secretary',
    })
    expect(request).toHaveBeenNthCalledWith(1, '/finance/budgetRequests/create', {
      title: 'Sound system',
      amount: '5000.00',
      purpose: 'Replace damaged equipment',
    }, { headers: scopedRequestHeaders('tenant') })
    expect(request).toHaveBeenNthCalledWith(
      2,
      '/finance/budgetRequests/submit/request%2F1',
      {},
      { headers: scopedRequestHeaders('tenant') },
    )
  })

  it('rejects malformed financial rows and propagates authorization errors', async () => {
    vi.spyOn(apiClient, 'get').mockResolvedValue({
      data: {
        status: true,
        data: [{ ...transaction, amount: 'not-money' }],
        pagination: { page: 1, limit: 25, total: 1, pages: 1 },
      },
    } as AxiosResponse)
    await expect(getFinanceTransactions({
      page: 1, limit: 25, type: '', accountId: '',
    })).rejects.toThrow('The API returned an invalid transaction amount.')

    vi.spyOn(apiClient, 'get').mockRejectedValue(new Error('Finance access denied'))
    await expect(getFinanceSummary()).rejects.toThrow('Finance access denied')
  })
})
