import type { AxiosResponse } from 'axios'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { apiClient, scopedRequestHeaders } from '../../shared/api/api-client'
import {
  buildCsv,
  buildFinanceMonthlyTrend,
  downloadCsv,
  getDateAttendanceReport,
} from './reports-api'

describe('reports API contracts', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('sends supported attendance date and department filters and drops member-level rows', async () => {
    const request = vi.spyOn(apiClient, 'get').mockResolvedValue({
      data: { status: true, data: {
        start_date: '2026-10-01',
        end_date: '2026-10-31',
        total_present: 18,
        total_absent: 5,
        total_excused: 2,
        attendance_rate: 72,
        member_attendance_summary: [{
          member_id: 'member-private',
          first_name: 'Sensitive',
          last_name: 'Member',
          present_count: 2,
          absent_count: 1,
          excused_count: 0,
          total_sessions: 3,
        }],
      } },
    } as AxiosResponse)

    await expect(getDateAttendanceReport({
      startDate: '2026-10-01',
      endDate: '2026-10-31',
      departmentId: 'department-1',
    })).resolves.toEqual({
      start_date: '2026-10-01',
      end_date: '2026-10-31',
      total_present: 18,
      total_absent: 5,
      total_excused: 2,
      attendance_rate: 72,
    })
    expect(request).toHaveBeenCalledWith('/reports/attendance', {
      headers: scopedRequestHeaders('tenant'),
      params: {
        start_date: '2026-10-01',
        end_date: '2026-10-31',
        department_id: 'department-1',
      },
    })
  })

  it('builds escaped CSV and neutralizes spreadsheet formulas in text fields', () => {
    expect(buildCsv([
      ['Department', 'Count'],
      ['Choir, "Youth"', 12],
      ['=HYPERLINK("https://example.test")', 1],
    ])).toBe(
      '"Department","Count"\r\n"Choir, ""Youth""","12"\r\n"\'=HYPERLINK(""https://example.test"")","1"',
    )
  })

  it('aggregates monthly transaction trends with exact decimal arithmetic', () => {
    const makeTransaction = (
      transactionId: string,
      type: 'income' | 'expense',
      amount: string,
      transactionDate: string,
    ) => ({
      transaction_id: transactionId,
      type,
      amount,
      category_id: null,
      category_name: null,
      account_id: null,
      account_name: null,
      transaction_date: transactionDate,
      description: null,
      reference_number: null,
      status: 'completed' as const,
    })

    expect(buildFinanceMonthlyTrend([
      makeTransaction('income-1', 'income', '9999999999.99', '2026-10-01'),
      makeTransaction('income-2', 'income', '0.01', '2026-10-15'),
      makeTransaction('expense-1', 'expense', '100000000.00', '2026-10-30'),
    ])).toEqual({
      points: [{
        month: '2026-10',
        income: '10000000000.00',
        expense: '100000000.00',
        incomeWidthPercent: 100,
        expenseWidthPercent: 1,
      }],
    })
  })

  it('omits a trend rather than coercing imprecise amounts or invalid dates', () => {
    const transaction = {
      transaction_id: 'transaction-1',
      type: 'income' as const,
      amount: 0.1,
      category_id: null,
      category_name: null,
      account_id: null,
      account_name: null,
      transaction_date: '2026-10-01',
      description: null,
      reference_number: null,
      status: 'completed' as const,
    }

    expect(buildFinanceMonthlyTrend([transaction])).toMatchObject({
      points: [],
      unavailableReason: expect.stringContaining('numeric amount'),
    })
    expect(buildFinanceMonthlyTrend([{
      ...transaction,
      amount: '1.00',
      transaction_date: '2026-02-30',
    }])).toMatchObject({
      points: [],
      unavailableReason: expect.stringContaining('invalid transaction date'),
    })
  })

  it('downloads the named CSV before revoking its object URL', () => {
    const createObjectURL = vi.fn(() => 'blob:report')
    const revokeObjectURL = vi.fn()
    vi.stubGlobal('URL', { createObjectURL, revokeObjectURL })
    vi.useFakeTimers()
    const clickedLinks: HTMLAnchorElement[] = []
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      clickedLinks.push(this)
    })

    downloadCsv('"value"', 'gatherly-report.csv')

    expect(createObjectURL).toHaveBeenCalledOnce()
    expect(clickedLinks[0]?.download).toBe('gatherly-report.csv')
    expect(clickedLinks[0] && document.body.contains(clickedLinks[0])).toBe(false)
    expect(revokeObjectURL).not.toHaveBeenCalled()
    vi.runAllTimers()
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:report')
  })

  it('rejects malformed or incomplete attendance report payloads', async () => {
    vi.spyOn(apiClient, 'get').mockResolvedValue({
      data: { status: true, data: {
        start_date: '2026-10-01',
        end_date: '2026-10-31',
        total_present: 3,
        total_absent: 1,
        total_excused: 0,
      } },
    } as AxiosResponse)

    await expect(getDateAttendanceReport({
      startDate: '2026-10-01',
      endDate: '2026-10-31',
      departmentId: '',
    })).rejects.toThrow('The API returned an invalid attendance member summary.')
  })
})
