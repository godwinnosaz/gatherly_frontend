import { apiClient, scopedRequestHeaders } from '../../shared/api/api-client'
import { unwrapApiResponse } from '../../shared/api/api-response'
import type { FinanceTransaction } from '../finance/finance-api'

export const reportsQueryKey = ['tenant-reports'] as const
export const dateAttendanceQueryKey = [...reportsQueryKey, 'attendance'] as const
export const followUpAnalyticsQueryKey = [...reportsQueryKey, 'follow-up-analytics'] as const

export interface DateAttendanceReport {
  start_date: string
  end_date: string
  total_present: number
  total_absent: number
  total_excused: number
  attendance_rate: number
}

export interface FinanceMonthlyTrendPoint {
  month: string
  income: string
  expense: string
  incomeWidthPercent: number
  expenseWidthPercent: number
}

export interface FinanceMonthlyTrend {
  points: FinanceMonthlyTrendPoint[]
  unavailableReason?: string
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function record(value: unknown, label: string): Record<string, unknown> {
  if (!isRecord(value)) throw new Error(`The API returned an invalid ${label}.`)
  return value
}

function string(value: unknown, label: string): string {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new Error(`The API returned an invalid ${label}.`)
  }
  return value
}

function number(value: unknown, label: string): number {
  const parsed = typeof value === 'number' ? value : Number(value)
  if (value === null || value === undefined || value === '' || !Number.isFinite(parsed)) {
    throw new Error(`The API returned an invalid ${label}.`)
  }
  return parsed
}

export async function getDateAttendanceReport({
  startDate,
  endDate,
  departmentId,
}: {
  startDate: string
  endDate: string
  departmentId: string
}): Promise<DateAttendanceReport> {
  const params: Record<string, string> = { start_date: startDate, end_date: endDate }
  if (departmentId) params.department_id = departmentId
  const response = await apiClient.get('/reports/attendance', {
    headers: scopedRequestHeaders('tenant'),
    params,
  })
  const report = record(unwrapApiResponse(response), 'date-bounded attendance report')
  if (!Array.isArray(report.member_attendance_summary)) {
    throw new Error('The API returned an invalid attendance member summary.')
  }
  return {
    start_date: string(report.start_date, 'attendance report start date'),
    end_date: string(report.end_date, 'attendance report end date'),
    total_present: number(report.total_present, 'present attendance count'),
    total_absent: number(report.total_absent, 'absent attendance count'),
    total_excused: number(report.total_excused, 'excused attendance count'),
    attendance_rate: number(report.attendance_rate, 'attendance rate'),
  }
}

function amountToCents(value: string): bigint | null {
  const match = /^(-?)(\d+)(?:\.(\d{1,2}))?$/.exec(value)
  if (!match) return null
  const digits = `${match[2]}${(match[3] ?? '').padEnd(2, '0')}`
  const cents = BigInt(digits)
  return match[1] === '-' ? -cents : cents
}

function formatCents(value: bigint): string {
  const absolute = value < 0n ? -value : value
  const sign = value < 0n ? '-' : ''
  return `${sign}${absolute / 100n}.${String(absolute % 100n).padStart(2, '0')}`
}

function validTransactionMonth(value: string): string | null {
  const date = value.slice(0, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null
  const parsed = new Date(`${date}T00:00:00.000Z`)
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date
    ? date.slice(0, 7)
    : null
}

export function buildFinanceMonthlyTrend(
  transactions: readonly FinanceTransaction[],
): FinanceMonthlyTrend {
  const monthly = new Map<string, { income: bigint; expense: bigint }>()

  for (const transaction of transactions) {
    if (typeof transaction.amount !== 'string') {
      return {
        points: [],
        unavailableReason: 'The API returned a numeric amount; monthly totals were omitted to avoid precision loss.',
      }
    }
    const month = validTransactionMonth(transaction.transaction_date)
    const amount = amountToCents(transaction.amount)
    if (!month || amount === null) {
      return {
        points: [],
        unavailableReason: 'The API returned an invalid transaction date or decimal amount; monthly totals were omitted.',
      }
    }
    const totals = monthly.get(month) ?? { income: 0n, expense: 0n }
    totals[transaction.type] += amount
    monthly.set(month, totals)
  }

  const rows = [...monthly.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([month, totals]) => ({ month, ...totals }))
  const maxAmount = rows.reduce((max, row) => {
    const income = row.income < 0n ? -row.income : row.income
    const expense = row.expense < 0n ? -row.expense : row.expense
    return income > max
      ? income > expense ? income : expense
      : expense > max ? expense : max
  }, 0n)

  return {
    points: rows.map((row) => {
      const incomeMagnitude = row.income < 0n ? -row.income : row.income
      const expenseMagnitude = row.expense < 0n ? -row.expense : row.expense
      return {
        month: row.month,
        income: formatCents(row.income),
        expense: formatCents(row.expense),
        incomeWidthPercent: maxAmount > 0n
          ? Number((incomeMagnitude * 10_000n) / maxAmount) / 100
          : 0,
        expenseWidthPercent: maxAmount > 0n
          ? Number((expenseMagnitude * 10_000n) / maxAmount) / 100
          : 0,
      }
    }),
  }
}

export type CsvValue = string | number | null | undefined

function csvCell(value: CsvValue): string {
  const raw = value === null || value === undefined ? '' : String(value)
  const safe = typeof value === 'string' && /^[\s]*[=+\-@]/.test(raw)
    ? `'${raw}`
    : raw
  return `"${safe.replace(/"/g, '""')}"`
}

export function buildCsv(rows: ReadonlyArray<ReadonlyArray<CsvValue>>): string {
  return rows.map((row) => row.map(csvCell).join(',')).join('\r\n')
}

export function downloadCsv(csv: string, fileName: string): void {
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 0)
}
