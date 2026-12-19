import { getPlatformBillingAnalytics, getPlatformOrganizations, getPlatformOverview } from './platform-admin-api'

function csvCell(value: unknown): string {
  const text = value === null || value === undefined ? '' : String(value)
  return `"${text.replace(/"/g, '""')}"`
}

function downloadCsv(filename: string, rows: unknown[][]): void {
  const csv = rows.map((row) => row.map(csvCell).join(',')).join('\r\n')
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

export async function exportPlatformCompanyReport(): Promise<number> {
  const [overview, billing] = await Promise.all([getPlatformOverview(), getPlatformBillingAnalytics()])
  const organisations = []
  let offset = 0
  let hasMore = true
  while (hasMore) {
    const page = await getPlatformOrganizations({ limit: 100, offset })
    organisations.push(...page.items)
    hasMore = page.pagination.has_more
    offset += page.pagination.limit
  }

  const rows: unknown[][] = [
    ['Gatherly company report', 'Generated at', new Date().toISOString()],
    ['Currency', 'NGN'],
    [],
    ['PLATFORM SUMMARY', 'METRIC', 'VALUE'],
    ['Platform', 'Total organisations', overview.organizations.total_organizations],
    ['Platform', 'Active organisations', overview.organizations.active_organizations],
    ['Platform', 'Trial organisations', overview.organizations.trial_organizations],
    ['Platform', 'Suspended organisations', overview.organizations.suspended_organizations],
    ['Platform', 'Completed onboarding', overview.organizations.completed_onboarding],
    ['Platform', 'Incomplete onboarding', overview.organizations.incomplete_onboarding],
    ['Platform', 'Total members', overview.members.total_members],
    ['Platform', 'Active members', overview.members.active_members],
    ['Platform', 'Total branches', overview.branches.total_branches],
    ['Platform', 'Active subscriptions', overview.subscriptions.active_subscriptions],
    ['Platform', 'Successful payment value', overview.payments.successful_payment_value],
    ['Platform', 'Estimated monthly recurring revenue', overview.estimated_monthly_recurring_revenue],
    [],
    ['ORGANISATIONS', 'TENANT ID', 'NAME', 'OWNER', 'OWNER EMAIL', 'CONTACT EMAIL', 'PHONE', 'LOCATION', 'STATUS', 'PLAN', 'SUBSCRIPTION STATUS', 'MEMBERS', 'BRANCHES', 'ONBOARDING COMPLETED', 'CREATED AT'],
    ...organisations.map((org) => [
      'Organisation', org.tenant_id, org.name, org.owner_name, org.owner_email,
      org.contact_email, org.contact_phone, org.location, org.status, org.plan_name || org.plan_key,
      org.subscription_status, org.member_count, org.branch_count, org.onboarding_completed, org.created_at,
    ]),
    [],
    ['MONTHLY COLLECTED REVENUE', 'MONTH', 'TRANSACTIONS', 'REVENUE'],
    ...billing.monthly_revenue.map((item) => ['Revenue', item.month, item.transactions, item.revenue]),
    [],
    ['SUBSCRIPTION PLAN PERFORMANCE', 'PLAN', 'ORGANISATIONS', 'ACTIVE', 'TRIAL', 'PAST DUE', 'ESTIMATED MRR'],
    ...billing.plans.map((plan) => ['Plan', plan.plan_name, plan.organisations, plan.active_subscriptions, plan.trial_subscriptions, plan.past_due_subscriptions, plan.estimated_monthly_recurring_revenue]),
    [],
    ['REVENUE BASIS', billing.revenue_basis],
    ['NOTE', 'This report reflects recorded platform data. Reconcile payment transactions against gateway settlements and accounting records.'],
  ]
  downloadCsv(`gatherly-company-report-${new Date().toISOString().slice(0, 10)}.csv`, rows)
  return organisations.length
}
