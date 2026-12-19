import { apiClient, scopedRequestHeaders } from '../../shared/api/api-client'
import { unwrapApiResponse } from '../../shared/api/api-response'

export const billingQueryKey = ['tenant-billing'] as const
export const billingPlansQueryKey = [...billingQueryKey, 'plans'] as const
export const billingStatusQueryKey = [...billingQueryKey, 'status'] as const
export const billingEntitlementsQueryKey = [...billingQueryKey, 'entitlements'] as const
export const billingHistoryQueryKey = [...billingQueryKey, 'history'] as const
export const networkBillingQueryKey = [...billingQueryKey, 'network'] as const

export type BillingAmount = number | string
export type BillingFrequency = 'monthly' | 'annual'
export type SubscriptionState = 'trial' | 'active' | 'expired' | 'cancelled' | 'past_due'
export type PaymentState = 'pending' | 'successful' | 'failed' | 'cancelled' | 'expired'
export type NetworkBillingMode = 'centralized' | 'independent'

export interface BillingPlan {
  plan_key: string
  name: string
  category: string
  description: string
  monthly_price: BillingAmount
  annual_price: BillingAmount
  annual_discount_percentage: BillingAmount
  member_limit: number | null
  additional_branch_limit: number | null
  branch_limit: number | null
  features: string[]
  email_automated_limit: number | null
  bulk_email_enabled: boolean
  is_available_for_checkout: boolean
  is_active: boolean
}

export interface BillingPlanCatalog {
  plans: BillingPlan[]
  currency: string
  gateway: string
  gateway_environment: string
  trial_duration_days: number
  annual_discount_percentage: BillingAmount
}

export interface EntitlementUsage {
  current: number
  limit: number | null
  remaining: number | null
  can_add?: boolean
  can_create?: boolean
  is_over_limit?: boolean
}

export interface BillingEntitlements {
  plan_key: string
  plan_name: string
  category: string
  subscription_status: string
  additional_branches: EntitlementUsage
  members: EntitlementUsage
  email_automated_limit: number | null
  email_automated_current: number
  bulk_email_enabled: boolean
  features: string[]
  upgrade_recommendation: {
    target_plans: string[]
    message: string
  } | null
  requires_enterprise_contact: boolean
}

export interface SubscriptionStatus {
  subscription_id: string
  tenant_id: string
  plan_key: string
  plan_name: string
  status: string
  raw_status: string
  billing_frequency: BillingFrequency
  currency: string
  gateway: string
  trial_ends_at: string | null
  current_period_end: string | null
  days_remaining: number
  hours_remaining: number
  is_trial: boolean
  is_active: boolean
  is_expired: boolean
  is_final_warning: boolean
  cancel_at_period_end: boolean
  trial: {
    granted: boolean
    is_active: boolean
    is_final_warning: boolean
    started_at: string | null
    ends_at: string | null
    days_remaining: number
    hours_remaining: number
  } | null
  current_period: {
    starts_at: string | null
    ends_at: string | null
    is_active: boolean
  } | null
  network_coverage: {
    is_covered_by_parent: boolean
    billing_mode: string
    parent_tenant_id: string | null
    parent_summary: {
      plan_key: string | null
      status: string | null
      renewal_date: string | null
    } | null
  } | null
  plan_details: BillingPlan | null
  entitlements: BillingEntitlements | null
}

export interface PaymentRecord {
  payment_id: string
  transaction_ref: string
  plan_key: string
  plan_name: string
  billing_frequency: BillingFrequency
  amount: BillingAmount
  currency: string
  status: PaymentState
  gateway: string
  gateway_reference: string | null
  paid_at: string | null
  created_at: string | null
}

export interface CheckoutRequest {
  plan_key: string
  billing_frequency: BillingFrequency
}

export interface CheckoutSession {
  payment_id: string
  transaction_ref: string
  checkout_id: string
  checkout_url: string
  amount: BillingAmount
  currency: string
  plan_key: string
  plan_name: string
  billing_frequency: BillingFrequency
  gateway: string
  status: 'pending'
}

export interface VerifiedPayment extends PaymentRecord {
  checkout_id: string | null
  period_start: string | null
  period_end: string | null
}

export interface CancellationResult {
  tenant_id: string
  status: string
  cancel_at_period_end: boolean
  access_until: string | null
  message: string
}

export interface NetworkBillingBranch {
  tenant_id: string
  name: string
  location: string | null
  tenant_status: string
  is_covered: boolean
  responsible_payer: string
  billing_mode: 'parent' | 'independent'
  branch_subscription: {
    plan_key: string
    status: string
    renewal_date: string | null
  }
}

export interface BranchDetachmentResult {
  detachment_id: string
  parent_tenant_id: string
  tenant_id: string
  organization_name: string
  organization_slug: string
  administrator_user_id: string
  administrator_name: string
  plan_key: string
  monthly_price: BillingAmount
  subscription_status: string
  requires_checkout: boolean
  preserved: {
    tenant_id_unchanged: boolean
    members_events_finance_attendance_and_other_tenant_records: boolean
    historical_parent_relationship: boolean
    payment_references_and_paid_through_dates: boolean
  }
  message: string
}

export interface NetworkBillingSummary {
  parent_tenant_id: string
  billing_mode: NetworkBillingMode
  parent_subscription: SubscriptionStatus
  network_allowance: {
    branch_limit: number | null
    member_limit: number | null
    branches_covered: number
    total_network_branches: number
    remaining_branch_allowance: number | null
  }
  branches: NetworkBillingBranch[]
}

export interface NetworkTransitionPreview {
  is_noop: boolean
  current_mode: NetworkBillingMode
  target_mode: NetworkBillingMode
  consequences: {
    summary: string
    parent_responsibility: string
    branch_responsibility: string
    double_billing_protection: string
    effective_date: string
  }
  affected_branches_count: number
  affected_branches: NetworkBillingBranch[]
  parent_plan: string
  requires_confirmation: boolean
  message: string | null
}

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

function optionalString(value: unknown): string | null {
  return typeof value === 'string' ? value : null
}

function asAmount(value: unknown, label: string): BillingAmount {
  if (typeof value === 'number' && Number.isFinite(value) && value >= 0) return value
  if (typeof value === 'string' && /^\d+(?:\.\d+)?$/.test(value)) return value
  throw new Error(`The API returned an invalid ${label}.`)
}

function asCount(value: unknown, label: string, nullable = false): number | null {
  if (nullable && (value === null || value === undefined)) return null
  const parsed = Number(value)
  if (!Number.isInteger(parsed) || parsed < 0) {
    throw new Error(`The API returned an invalid ${label}.`)
  }
  return parsed
}

function asBoolean(value: unknown, label: string): boolean {
  if (value === true || value === 1 || value === '1') return true
  if (value === false || value === 0 || value === '0') return false
  throw new Error(`The API returned an invalid ${label}.`)
}

function asFrequency(value: unknown): BillingFrequency {
  if (value === 'monthly' || value === 'annual') return value
  throw new Error('The API returned an invalid billing frequency.')
}

function parsePlan(value: unknown): BillingPlan {
  const plan = asRecord(value, 'subscription plan')
  const features = asArray(plan.features, 'plan features')
  if (!features.every((feature) => typeof feature === 'string')) {
    throw new Error('The API returned invalid plan features.')
  }
  return {
    plan_key: asString(plan.plan_key, 'plan key'),
    name: asString(plan.name, 'plan name'),
    category: asString(plan.category, 'plan category'),
    description: typeof plan.description === 'string' ? plan.description : '',
    monthly_price: asAmount(plan.monthly_price, 'monthly price'),
    annual_price: asAmount(plan.annual_price, 'annual price'),
    annual_discount_percentage: asAmount(plan.annual_discount_percentage, 'annual discount'),
    // The live API uses 0 to mean an unlimited member allowance.
    member_limit: plan.member_limit === 0 || plan.member_limit === '0'
      ? null
      : asCount(plan.member_limit, 'plan member limit', true),
    additional_branch_limit: asCount(plan.additional_branch_limit, 'additional branch limit', true),
    branch_limit: asCount(plan.branch_limit, 'plan branch limit', true),
    features: features as string[],
    email_automated_limit: asCount(plan.email_automated_limit, 'automated email limit', true),
    bulk_email_enabled: asBoolean(plan.bulk_email_enabled, 'bulk email availability'),
    is_available_for_checkout: asBoolean(plan.is_available_for_checkout, 'plan checkout availability'),
    is_active: asBoolean(plan.is_active, 'plan active state'),
  }
}

function parseUsage(value: unknown, label: string): EntitlementUsage {
  const usage = asRecord(value, label)
  return {
    current: asCount(usage.current, `${label} current usage`) ?? 0,
    limit: asCount(usage.limit, `${label} limit`, true),
    remaining: asCount(usage.remaining, `${label} remaining usage`, true),
    ...(usage.can_add !== undefined ? { can_add: asBoolean(usage.can_add, `${label} add permission`) } : {}),
    ...(usage.can_create !== undefined
      ? { can_create: asBoolean(usage.can_create, `${label} creation permission`) }
      : {}),
    ...(usage.is_over_limit !== undefined
      ? { is_over_limit: asBoolean(usage.is_over_limit, `${label} over-limit state`) }
      : {}),
  }
}

function parseEntitlements(value: unknown): BillingEntitlements {
  const entitlements = asRecord(value, 'billing entitlements')
  const rawFeatures = entitlements.features
  const features = rawFeatures === undefined ? [] : asArray(rawFeatures, 'entitlement features')
  if (!features.every((feature) => typeof feature === 'string')) {
    throw new Error('The API returned invalid entitlement features.')
  }
  const rawRecommendation = entitlements.upgrade_recommendation
  let upgradeRecommendation: BillingEntitlements['upgrade_recommendation'] = null
  if (rawRecommendation !== null && rawRecommendation !== undefined) {
    const recommendation = asRecord(rawRecommendation, 'upgrade recommendation')
    const targetPlans = asArray(recommendation.target_plans, 'upgrade target plans')
    if (!targetPlans.every((target) => typeof target === 'string')) {
      throw new Error('The API returned invalid upgrade target plans.')
    }
    upgradeRecommendation = {
      target_plans: targetPlans as string[],
      message: asString(recommendation.message, 'upgrade recommendation'),
    }
  }

  return {
    plan_key: asString(entitlements.plan_key, 'entitlement plan key'),
    plan_name: asString(entitlements.plan_name, 'entitlement plan name'),
    category: asString(entitlements.category, 'entitlement plan category'),
    subscription_status: asString(entitlements.subscription_status, 'entitlement subscription status'),
    additional_branches: parseUsage(entitlements.additional_branches, 'additional branches'),
    members: parseUsage(entitlements.members, 'members'),
    email_automated_limit: asCount(
      entitlements.email_automated_limit,
      'automated email limit',
      true,
    ),
    email_automated_current: asCount(entitlements.email_automated_current, 'automated email usage') ?? 0,
    bulk_email_enabled: asBoolean(entitlements.bulk_email_enabled, 'bulk email entitlement'),
    features: features as string[],
    upgrade_recommendation: upgradeRecommendation,
    requires_enterprise_contact: asBoolean(
      entitlements.requires_enterprise_contact ?? false,
      'enterprise contact requirement',
    ),
  }
}

function optionalCount(value: unknown, label: string): number {
  return asCount(value ?? 0, label) ?? 0
}

function parseSubscriptionStatus(value: unknown): SubscriptionStatus {
  const status = asRecord(value, 'subscription status')
  const rawTrial = status.trial
  const trial = rawTrial === null || rawTrial === undefined
    ? null
    : (() => {
        const row = asRecord(rawTrial, 'trial status')
        return {
          granted: asBoolean(row.granted, 'trial grant state'),
          is_active: asBoolean(row.is_active, 'trial active state'),
          is_final_warning: asBoolean(row.is_final_warning, 'trial warning state'),
          started_at: optionalString(row.started_at),
          ends_at: optionalString(row.ends_at),
          days_remaining: optionalCount(row.days_remaining, 'trial days remaining'),
          hours_remaining: optionalCount(row.hours_remaining, 'trial hours remaining'),
        }
      })()
  const rawPeriod = status.current_period
  const currentPeriod = rawPeriod === null || rawPeriod === undefined
    ? null
    : (() => {
        const row = asRecord(rawPeriod, 'subscription billing period')
        return {
          starts_at: optionalString(row.starts_at),
          ends_at: optionalString(row.ends_at),
          is_active: asBoolean(row.is_active, 'billing period active state'),
        }
      })()
  const rawNetworkCoverage = status.network_coverage
  const networkCoverage = rawNetworkCoverage === null || rawNetworkCoverage === undefined
    ? null
    : (() => {
        const row = asRecord(rawNetworkCoverage, 'network coverage')
        const rawParentSummary = row.parent_summary
        let parentSummary: SubscriptionStatus['network_coverage'] extends infer Coverage
          ? Coverage extends { parent_summary: infer Summary } ? Summary : never
          : never = null
        if (rawParentSummary !== null && rawParentSummary !== undefined) {
          const parent = asRecord(rawParentSummary, 'parent subscription summary')
          parentSummary = {
            plan_key: optionalString(parent.plan_key),
            status: optionalString(parent.status),
            renewal_date: optionalString(parent.renewal_date),
          }
        }
        return {
          is_covered_by_parent: asBoolean(row.is_covered_by_parent, 'network coverage state'),
          billing_mode: asString(row.billing_mode, 'network billing mode'),
          parent_tenant_id: optionalString(row.parent_tenant_id),
          parent_summary: parentSummary,
        }
      })()

  return {
    // The API's safe fallback for a tenant without a subscription has an empty ID.
    subscription_id: optionalString(status.subscription_id) ?? '',
    tenant_id: asString(status.tenant_id, 'subscription tenant ID'),
    plan_key: asString(status.plan_key ?? status.plan_id, 'subscription plan key'),
    plan_name: asString(status.plan_name, 'subscription plan name'),
    status: asString(status.status, 'subscription state'),
    raw_status: asString(status.raw_status ?? status.status, 'raw subscription state'),
    billing_frequency: asFrequency(status.billing_frequency),
    currency: asString(status.currency, 'subscription currency'),
    gateway: asString(status.gateway, 'subscription gateway'),
    trial_ends_at: optionalString(status.trial_ends_at),
    current_period_end: optionalString(status.current_period_end),
    days_remaining: optionalCount(status.days_remaining, 'subscription days remaining'),
    hours_remaining: optionalCount(status.hours_remaining, 'subscription hours remaining'),
    is_trial: asBoolean(status.is_trial, 'subscription trial state'),
    is_active: asBoolean(status.is_active, 'subscription active state'),
    is_expired: asBoolean(status.is_expired, 'subscription expiration state'),
    is_final_warning: asBoolean(status.is_final_warning, 'subscription warning state'),
    cancel_at_period_end: asBoolean(status.cancel_at_period_end, 'subscription cancellation state'),
    trial,
    current_period: currentPeriod,
    network_coverage: networkCoverage,
    plan_details: status.plan_details === null || status.plan_details === undefined
      ? null
      : parsePlan(status.plan_details),
    entitlements: status.entitlements === null || status.entitlements === undefined
      ? null
      : parseEntitlements(status.entitlements),
  }
}

function parsePayment(value: unknown): PaymentRecord {
  const payment = asRecord(value, 'payment record')
  const paymentStatus = payment.status
  if (!['pending', 'successful', 'failed', 'cancelled', 'expired'].includes(String(paymentStatus))) {
    throw new Error('The API returned an invalid payment status.')
  }
  return {
    payment_id: asString(payment.payment_id, 'payment ID'),
    transaction_ref: asString(payment.transaction_ref, 'payment reference'),
    plan_key: asString(payment.plan_key, 'payment plan key'),
    plan_name: asString(payment.plan_name, 'payment plan name'),
    billing_frequency: asFrequency(payment.billing_frequency),
    amount: asAmount(payment.amount, 'payment amount'),
    currency: asString(payment.currency, 'payment currency'),
    status: paymentStatus as PaymentState,
    gateway: asString(payment.gateway, 'payment gateway'),
    gateway_reference: optionalString(payment.gateway_reference),
    paid_at: optionalString(payment.paid_at),
    created_at: optionalString(payment.created_at),
  }
}

function parsePaymentVerification(value: unknown): VerifiedPayment {
  const payment = asRecord(value, 'verified payment')
  const record = parsePayment(payment)
  return {
    ...record,
    checkout_id: optionalString(payment.checkout_id),
    period_start: optionalString(payment.period_start),
    period_end: optionalString(payment.period_end),
  }
}

function parseNetworkBranch(value: unknown): NetworkBillingBranch {
  const branch = asRecord(value, 'network branch')
  const subscription = asRecord(branch.branch_subscription, 'branch subscription')
  return {
    tenant_id: asString(branch.tenant_id, 'branch tenant ID'),
    name: asString(branch.name, 'branch name'),
    location: optionalString(branch.location),
    tenant_status: asString(branch.tenant_status, 'branch organization status'),
    is_covered: asBoolean(branch.is_covered, 'branch coverage state'),
    responsible_payer: asString(branch.responsible_payer, 'branch payer'),
    billing_mode: branch.billing_mode === 'independent' || branch.responsible_payer === 'independent_branch' ? 'independent' : 'parent',
    branch_subscription: {
      plan_key: asString(subscription.plan_key, 'branch plan key'),
      status: asString(subscription.status, 'branch subscription status'),
      renewal_date: optionalString(subscription.renewal_date),
    },
  }
}

function parseNetworkSummary(value: unknown): NetworkBillingSummary {
  const summary = asRecord(value, 'network billing summary')
  const mode = summary.billing_mode
  if (mode !== 'centralized' && mode !== 'independent') {
    throw new Error('The API returned an invalid network billing mode.')
  }
  const allowance = asRecord(summary.network_allowance, 'network billing allowance')
  return {
    parent_tenant_id: asString(summary.parent_tenant_id, 'parent tenant ID'),
    billing_mode: mode,
    parent_subscription: parseSubscriptionStatus(summary.parent_subscription),
    network_allowance: {
      branch_limit: asCount(allowance.branch_limit, 'network branch limit', true),
      member_limit: asCount(allowance.member_limit, 'network member limit', true),
      branches_covered: asCount(allowance.branches_covered, 'covered branch count') ?? 0,
      total_network_branches: asCount(allowance.total_network_branches, 'network branch count') ?? 0,
      remaining_branch_allowance: asCount(
        allowance.remaining_branch_allowance,
        'remaining network branch allowance',
        true,
      ),
    },
    branches: asArray(summary.branches, 'network branch list').map(parseNetworkBranch),
  }
}

function parseNetworkPreview(value: unknown): NetworkTransitionPreview {
  const preview = asRecord(value, 'network billing transition preview')
  const currentMode = preview.current_mode
  const targetMode = preview.target_mode
  if (
    (currentMode !== 'centralized' && currentMode !== 'independent') ||
    (targetMode !== 'centralized' && targetMode !== 'independent')
  ) {
    throw new Error('The API returned an invalid network billing transition mode.')
  }
  const consequences = asRecord(preview.consequences, 'network billing consequences')
  return {
    is_noop: asBoolean(preview.is_noop, 'network transition no-op state'),
    current_mode: currentMode,
    target_mode: targetMode,
    consequences: {
      summary: asString(consequences.summary, 'network transition summary'),
      parent_responsibility: asString(consequences.parent_responsibility, 'parent billing responsibility'),
      branch_responsibility: asString(consequences.branch_responsibility, 'branch billing responsibility'),
      double_billing_protection: asString(
        consequences.double_billing_protection,
        'network double-billing protection',
      ),
      effective_date: asString(consequences.effective_date, 'transition effective date'),
    },
    affected_branches_count: optionalCount(preview.affected_branches_count, 'affected branch count'),
    affected_branches: asArray(preview.affected_branches, 'affected branch list').map(parseNetworkBranch),
    parent_plan: asString(preview.parent_plan, 'parent network plan'),
    requires_confirmation: asBoolean(preview.requires_confirmation, 'transition confirmation requirement'),
    message: optionalString(preview.message),
  }
}

export async function getBillingPlans(): Promise<BillingPlanCatalog> {
  const response = await apiClient.get('/billing/plans')
  const catalog = asRecord(unwrapApiResponse(response), 'billing plan catalogue')
  return {
    plans: asArray(catalog.plans, 'billing plan list').map(parsePlan),
    currency: asString(catalog.currency, 'billing currency'),
    gateway: asString(catalog.gateway, 'payment gateway'),
    gateway_environment: asString(catalog.bachs_environment, 'payment gateway environment'),
    trial_duration_days: optionalCount(catalog.trial_duration_days, 'trial duration'),
    annual_discount_percentage: asAmount(catalog.annual_discount_percentage, 'annual discount'),
  }
}

export async function getBillingStatus(): Promise<SubscriptionStatus> {
  const response = await apiClient.get('/billing/status', {
    headers: scopedRequestHeaders('tenant'),
  })
  return parseSubscriptionStatus(unwrapApiResponse(response))
}

export async function getBillingEntitlements(): Promise<BillingEntitlements> {
  const response = await apiClient.get('/billing/entitlements', {
    headers: scopedRequestHeaders('tenant'),
  })
  return parseEntitlements(unwrapApiResponse(response))
}

export async function getBillingHistory(limit = 100): Promise<PaymentRecord[]> {
  const response = await apiClient.get('/billing/history', {
    headers: scopedRequestHeaders('tenant'),
    params: { limit: Math.min(100, Math.max(1, Math.trunc(limit))) },
  })
  return asArray(unwrapApiResponse(response), 'billing history').map(parsePayment)
}

function safeBachsCheckoutUrl(value: unknown): string {
  const raw = asString(value, 'checkout URL')
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    throw new Error('The API returned an invalid checkout URL.')
  }
  if (url.protocol !== 'https:' || !/(^|\.)bachs\.io$/i.test(url.hostname)) {
    throw new Error('The API returned a checkout URL outside the supported Bachs gateway.')
  }
  return url.toString()
}

export async function initializeCheckout(input: CheckoutRequest): Promise<CheckoutSession> {
  const response = await apiClient.post('/billing/initializeCheckout', {
    plan_key: input.plan_key,
    billing_frequency: input.billing_frequency,
  }, {
    headers: scopedRequestHeaders('tenant'),
  })
  const checkout = asRecord(unwrapApiResponse(response), 'checkout session')
  if (checkout.status !== 'pending') {
    throw new Error('The API returned a checkout that is not pending.')
  }
  return {
    payment_id: asString(checkout.payment_id, 'payment ID'),
    transaction_ref: asString(checkout.transaction_ref, 'payment reference'),
    checkout_id: asString(checkout.checkout_id, 'checkout ID'),
    checkout_url: safeBachsCheckoutUrl(checkout.checkout_url),
    amount: asAmount(checkout.amount, 'checkout amount'),
    currency: asString(checkout.currency, 'checkout currency'),
    plan_key: asString(checkout.plan_key, 'checkout plan key'),
    plan_name: asString(checkout.plan_name, 'checkout plan name'),
    billing_frequency: asFrequency(checkout.billing_frequency),
    gateway: asString(checkout.gateway, 'checkout gateway'),
    status: 'pending',
  }
}

export async function verifyPayment(reference: string): Promise<VerifiedPayment> {
  const response = await apiClient.get(
    `/billing/verifyPayment/${encodeURIComponent(reference)}`,
    { headers: scopedRequestHeaders('tenant') },
  )
  return parsePaymentVerification(unwrapApiResponse(response))
}

export async function cancelSubscription(reason: string): Promise<CancellationResult> {
  const response = await apiClient.post('/billing/cancel', {
    ...(reason.trim() ? { reason: reason.trim() } : {}),
  }, {
    headers: scopedRequestHeaders('tenant'),
  })
  const result = asRecord(unwrapApiResponse(response), 'subscription cancellation result')
  return {
    tenant_id: asString(result.tenant_id, 'cancellation tenant ID'),
    status: asString(result.status, 'subscription state'),
    cancel_at_period_end: asBoolean(result.cancel_at_period_end, 'period-end cancellation state'),
    access_until: optionalString(result.access_until),
    message: asString(result.message, 'cancellation message'),
  }
}

export async function getNetworkBilling(): Promise<NetworkBillingSummary> {
  const response = await apiClient.get('/billing/network', {
    headers: scopedRequestHeaders('tenant'),
  })
  return parseNetworkSummary(unwrapApiResponse(response))
}

export async function previewNetworkBillingTransition(
  targetMode: NetworkBillingMode,
): Promise<NetworkTransitionPreview> {
  const response = await apiClient.post('/billing/networkPreviewTransition', {
    target_mode: targetMode,
  }, {
    headers: scopedRequestHeaders('tenant'),
  })
  return parseNetworkPreview(unwrapApiResponse(response))
}

export async function setNetworkBranchBillingMode(
  branchTenantId: string,
  billingMode: 'parent' | 'independent',
): Promise<{ branch_tenant_id: string; billing_mode: 'parent' | 'independent'; message: string }> {
  const response = await apiClient.post('/billing/setBranchBillingMode', {
    branch_tenant_id: branchTenantId,
    billing_mode: billingMode,
  }, {
    headers: scopedRequestHeaders('tenant'),
  })
  const result = asRecord(unwrapApiResponse(response), 'branch billing responsibility')
  if (result.billing_mode !== 'parent' && result.billing_mode !== 'independent') {
    throw new Error('The API returned an invalid branch billing mode.')
  }
  return {
    branch_tenant_id: asString(result.branch_tenant_id, 'branch tenant ID'),
    billing_mode: result.billing_mode,
    message: asString(result.message, 'branch billing message'),
  }
}
export interface BranchAdministratorInvitation {
  branch_tenant_id: string
  email: string
  role: 'fellowship_admin'
  invitation_created: boolean
  email_sent: boolean
  expires_at: string
  invitation_link?: string
  invitation_token?: string
  message: string
}

export async function inviteNetworkBranchAdministrator(
  branchTenantId: string,
  email: string,
  firstName = '',
): Promise<BranchAdministratorInvitation> {
  const response = await apiClient.post('/billing/inviteBranchAdministrator', {
    branch_tenant_id: branchTenantId,
    email: email.trim(),
    ...(firstName.trim() ? { first_name: firstName.trim() } : {}),
  }, {
    headers: scopedRequestHeaders('tenant'),
  })
  const result = asRecord(unwrapApiResponse(response), 'branch administrator invitation')
  return {
    branch_tenant_id: asString(result.branch_tenant_id, 'branch tenant ID'),
    email: asString(result.email, 'administrator email'),
    role: 'fellowship_admin',
    invitation_created: asBoolean(result.invitation_created, 'invitation creation status'),
    email_sent: asBoolean(result.email_sent, 'invitation email status'),
    expires_at: asString(result.expires_at, 'invitation expiry'),
    ...(typeof result.invitation_link === 'string' ? { invitation_link: result.invitation_link } : {}),
    ...(typeof result.invitation_token === 'string' ? { invitation_token: result.invitation_token } : {}),
    message: asString(result.message, 'invitation message'),
  }
}

export async function detachNetworkBranch(
  branchTenantId: string,
  standalonePlanKey: 'starter' | 'growth',
  notes: string,
): Promise<BranchDetachmentResult> {
  const response = await apiClient.post('/billing/detachBranch', {
    branch_tenant_id: branchTenantId,
    standalone_plan_key: standalonePlanKey,
    confirm: true,
    ...(notes.trim() ? { notes: notes.trim() } : {}),
  }, {
    headers: scopedRequestHeaders('tenant'),
  })
  const result = asRecord(unwrapApiResponse(response), 'branch detachment result')
  const preserved = asRecord(result.preserved, 'branch data preservation result')
  return {
    detachment_id: asString(result.detachment_id, 'detachment ID'),
    parent_tenant_id: asString(result.parent_tenant_id, 'parent tenant ID'),
    tenant_id: asString(result.tenant_id, 'standalone tenant ID'),
    organization_name: asString(result.organization_name, 'organization name'),
    organization_slug: asString(result.organization_slug, 'organization slug'),
    administrator_user_id: asString(result.administrator_user_id, 'standalone administrator ID'),
    administrator_name: asString(result.administrator_name, 'standalone administrator name'),
    plan_key: asString(result.plan_key, 'standalone plan key'),
    monthly_price: asAmount(result.monthly_price, 'standalone monthly price'),
    subscription_status: asString(result.subscription_status, 'standalone subscription status'),
    requires_checkout: asBoolean(result.requires_checkout, 'standalone checkout requirement'),
    preserved: {
      tenant_id_unchanged: asBoolean(preserved.tenant_id_unchanged, 'tenant ID preservation'),
      members_events_finance_attendance_and_other_tenant_records: asBoolean(
        preserved.members_events_finance_attendance_and_other_tenant_records,
        'tenant data preservation',
      ),
      historical_parent_relationship: asBoolean(preserved.historical_parent_relationship, 'parent history preservation'),
      payment_references_and_paid_through_dates: asBoolean(
        preserved.payment_references_and_paid_through_dates,
        'payment history preservation',
      ),
    },
    message: asString(result.message, 'branch detachment message'),
  }
}

export async function confirmNetworkBillingTransition(
  targetMode: NetworkBillingMode,
  notes: string,
): Promise<{ billing_mode: NetworkBillingMode; message: string }> {
  const response = await apiClient.post('/billing/networkConfirmTransition', {
    target_mode: targetMode,
    confirm: true,
    ...(notes.trim() ? { notes: notes.trim() } : {}),
  }, {
    headers: scopedRequestHeaders('tenant'),
  })
  const result = asRecord(unwrapApiResponse(response), 'network billing transition result')
  if (result.billing_mode !== 'centralized' && result.billing_mode !== 'independent') {
    throw new Error('The API returned an invalid confirmed network billing mode.')
  }
  return {
    billing_mode: result.billing_mode,
    message: asString(result.message, 'network transition confirmation message'),
  }
}
