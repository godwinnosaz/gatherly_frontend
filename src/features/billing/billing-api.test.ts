import type { AxiosResponse } from 'axios'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { apiClient, scopedRequestHeaders } from '../../shared/api/api-client'
import {
  cancelSubscription,
  confirmNetworkBillingTransition,
  detachNetworkBranch,
  inviteNetworkBranchAdministrator,
  getBillingEntitlements,
  getBillingHistory,
  getBillingPlans,
  getBillingStatus,
  getNetworkBilling,
  initializeCheckout,
  previewNetworkBillingTransition,
  verifyPayment,
} from './billing-api'

const plan = {
  plan_key: 'growth',
  name: 'Growth',
  category: 'individual',
  description: 'For expanding organizations.',
  monthly_price: 3000,
  annual_price: 31680,
  annual_discount_percentage: 12,
  member_limit: null,
  additional_branch_limit: 0,
  branch_limit: 1,
  features: ['All Gatherly features included', 'Unlimited members', 'Single church workspace', 'No branch creation'],
  email_automated_limit: null,
  bulk_email_enabled: true,
  is_available_for_checkout: true,
  is_active: true,
}

const enterprisePlan = {
  ...plan,
  plan_key: 'network',
  name: 'Enterprise',
  category: 'network',
  description: 'For organizations that need unlimited branches.',
  monthly_price: 5000,
  annual_price: 52800,
  additional_branch_limit: null,
  branch_limit: null,
  features: ['Create and manage unlimited branches', 'Each branch can be parent-funded or independently subscribed at NGN 1,500 or NGN 3,000'],
}

const entitlements = {
  plan_key: 'growth',
  plan_name: 'Growth',
  category: 'individual',
  subscription_status: 'active',
  additional_branches: {
    current: 1,
    limit: 1,
    included_limit: 1,
    custom_limit: null,
    remaining: 0,
    can_create: false,
    is_over_limit: false,
  },
  members: {
    current: 120,
    limit: null,
    included_limit: null,
    custom_limit: null,
    remaining: null,
    can_add: true,
  },
  email_automated_limit: null,
  email_automated_current: 23,
  bulk_email_enabled: true,
  features: ['Branch-level permissions'],
  upgrade_recommendation: null,
  requires_enterprise_contact: false,
}

const subscription = {
  subscription_id: 'sub-1',
  tenant_id: 'tenant-1',
  plan_id: 'growth',
  plan_key: 'growth',
  plan_name: 'Growth',
  status: 'trial',
  raw_status: 'trial',
  billing_frequency: 'monthly',
  currency: 'NGN',
  gateway: 'bachs',
  trial_ends_at: '2026-12-01 10:00:00',
  current_period_end: '2026-12-01 10:00:00',
  days_remaining: 15,
  hours_remaining: 350,
  is_trial: true,
  is_active: true,
  is_expired: false,
  is_final_warning: false,
  cancel_at_period_end: false,
  trial: {
    granted: true,
    is_active: true,
    is_final_warning: false,
    started_at: '2026-11-01 10:00:00',
    ends_at: '2026-12-01 10:00:00',
    days_remaining: 15,
    hours_remaining: 350,
  },
  current_period: {
    starts_at: '2026-11-01 10:00:00',
    ends_at: '2026-12-01 10:00:00',
    is_active: false,
  },
  network_coverage: {
    is_covered_by_parent: false,
    billing_mode: 'none',
    parent_tenant_id: null,
    parent_summary: null,
  },
  plan_details: plan,
  entitlements,
}

const payment = {
  payment_id: 'payment-1',
  transaction_ref: 'gath-reference-123',
  plan_key: 'growth',
  plan_name: 'Growth',
  billing_frequency: 'annual',
  amount: '31680.00',
  currency: 'NGN',
  status: 'successful',
  gateway: 'bachs',
  gateway_reference: 'gateway-ref-1',
  paid_at: '2026-11-15 10:00:00',
  created_at: '2026-11-15 09:00:00',
}

const networkBranch = {
  tenant_id: 'tenant-branch-1',
  name: 'North campus',
  slug: 'north',
  location: 'North',
  contact_email: 'north@example.test',
  tenant_status: 'active',
  is_covered: true,
  responsible_payer: 'parent_network',
  branch_subscription: {
    plan_key: 'starter',
    status: 'covered',
    renewal_date: '2026-12-01 10:00:00',
  },
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('billing API contracts', () => {
  it('reads the public live plan catalogue and retains returned price and feature fields', async () => {
    const request = vi.spyOn(apiClient, 'get').mockResolvedValue({
      data: {
        status: true,
        data: {
          plans: [plan, enterprisePlan],
          currency: 'NGN',
          gateway: 'bachs',
          bachs_environment: 'sandbox',
          trial_duration_days: 30,
          annual_discount_percentage: 12,
        },
      },
    } as AxiosResponse)

    await expect(getBillingPlans()).resolves.toMatchObject({
      plans: [
        {
          monthly_price: 3000,
          annual_price: 31680,
          member_limit: null,
          additional_branch_limit: 0,
          branch_limit: 1,
          features: ['All Gatherly features included', 'Unlimited members', 'Single church workspace', 'No branch creation'],
        },
        {
          plan_key: 'network',
          name: 'Enterprise',
          monthly_price: 5000,
          annual_price: 52800,
          additional_branch_limit: null,
          branch_limit: null,
        },
      ],
      currency: 'NGN',
      gateway: 'bachs',
      gateway_environment: 'sandbox',
      trial_duration_days: 30,
    })
    expect(request).toHaveBeenCalledWith('/billing/plans')
  })

  it('parses backend-authoritative trial status and entitlement usage', async () => {
    const request = vi.spyOn(apiClient, 'get')
      .mockResolvedValueOnce({ data: { status: true, data: subscription } } as AxiosResponse)
      .mockResolvedValueOnce({ data: { status: true, data: entitlements } } as AxiosResponse)

    await expect(getBillingStatus()).resolves.toMatchObject({
      status: 'trial',
      is_trial: true,
      is_final_warning: false,
      days_remaining: 15,
      trial: { ends_at: '2026-12-01 10:00:00' },
      plan_details: { monthly_price: 3000 },
    })
    await expect(getBillingEntitlements()).resolves.toMatchObject({
      members: { current: 120, limit: null, remaining: null }, 
      additional_branches: { current: 1, limit: 1, can_create: false },
      bulk_email_enabled: true,
    })
    expect(request).toHaveBeenNthCalledWith(1, '/billing/status', {
      headers: scopedRequestHeaders('tenant'),
    })
    expect(request).toHaveBeenNthCalledWith(2, '/billing/entitlements', {
      headers: scopedRequestHeaders('tenant'),
    })
  })

  it('loads capped payment history and retains decimal-string amount and currency', async () => {
    const request = vi.spyOn(apiClient, 'get').mockResolvedValue({
      data: { status: true, data: [payment] },
    } as AxiosResponse)

    await expect(getBillingHistory(500)).resolves.toMatchObject([
      { amount: '31680.00', currency: 'NGN', status: 'successful' },
    ])
    expect(request).toHaveBeenCalledWith('/billing/history', {
      headers: scopedRequestHeaders('tenant'),
      params: { limit: 100 },
    })
  })

  it('initializes server-priced checkout without sending a client amount', async () => {
    const request = vi.spyOn(apiClient, 'post').mockResolvedValue({
      data: {
        status: true,
        data: {
          payment_id: 'payment-2',
          transaction_ref: 'gath-reference-456',
          checkout_id: 'checkout-1',
          checkout_url: 'https://sandbox-checkout.bachs.io/pay/checkout-1',
          amount: '31680.00',
          currency: 'NGN',
          plan_key: 'growth',
          plan_name: 'Growth',
          billing_frequency: 'annual',
          gateway: 'bachs',
          status: 'pending',
        },
      },
    } as AxiosResponse)

    await expect(initializeCheckout({
      plan_key: 'growth',
      billing_frequency: 'annual',
    })).resolves.toMatchObject({
      amount: '31680.00',
      currency: 'NGN',
      status: 'pending',
    })
    expect(request).toHaveBeenCalledWith('/billing/initializeCheckout', {
      plan_key: 'growth',
      billing_frequency: 'annual',
    }, { headers: scopedRequestHeaders('tenant') })
  })

  it('rejects unsafe checkout URLs and non-pending initialization responses', async () => {
    const request = vi.spyOn(apiClient, 'post').mockResolvedValue({
      data: {
        status: true,
        data: {
          payment_id: 'payment-2',
          transaction_ref: 'gath-reference-456',
          checkout_id: 'checkout-1',
          checkout_url: 'javascript:alert(1)',
          amount: 31680,
          currency: 'NGN',
          plan_key: 'growth',
          plan_name: 'Growth',
          billing_frequency: 'annual',
          gateway: 'bachs',
          status: 'pending',
        },
      },
    } as AxiosResponse)

    await expect(initializeCheckout({
      plan_key: 'growth',
      billing_frequency: 'annual',
    })).rejects.toThrow('checkout URL outside the supported Bachs gateway')
    request.mockResolvedValue({
      data: {
        status: true,
        data: {
          payment_id: 'payment-2',
          transaction_ref: 'gath-reference-456',
          checkout_id: 'checkout-1',
          checkout_url: 'https://checkout.bachs.io/pay/checkout-1',
          amount: 31680,
          currency: 'NGN',
          plan_key: 'growth',
          plan_name: 'Growth',
          billing_frequency: 'annual',
          gateway: 'bachs',
          status: 'successful',
        },
      },
    } as AxiosResponse)
    await expect(initializeCheckout({
      plan_key: 'growth',
      billing_frequency: 'annual',
    })).rejects.toThrow('checkout that is not pending')
  })

  it('verifies payments by encoded reference and treats backend state as authoritative', async () => {
    const request = vi.spyOn(apiClient, 'get').mockResolvedValue({
      data: {
        status: true,
        data: {
          ...payment,
          checkout_id: 'checkout-1',
          period_start: '2026-11-15 10:00:00',
          period_end: '2026-12-15 10:00:00',
        },
      },
    } as AxiosResponse)

    await expect(verifyPayment('gath/ref 123')).resolves.toMatchObject({
      status: 'successful',
      amount: '31680.00',
      period_end: '2026-12-15 10:00:00',
    })
    expect(request).toHaveBeenCalledWith('/billing/verifyPayment/gath%2Fref%20123', {
      headers: scopedRequestHeaders('tenant'),
    })
  })

  it('schedules cancellation at period end with an optional trimmed reason', async () => {
    const request = vi.spyOn(apiClient, 'post').mockResolvedValue({
      data: {
        status: true,
        data: {
          tenant_id: 'tenant-1',
          status: 'active',
          cancel_at_period_end: true,
          access_until: '2026-12-15 10:00:00',
          message: 'Subscription will remain active until the end of the current billing cycle.',
        },
      },
    } as AxiosResponse)

    await expect(cancelSubscription('  Budget review  ')).resolves.toMatchObject({
      cancel_at_period_end: true,
      access_until: '2026-12-15 10:00:00',
    })
    expect(request).toHaveBeenCalledWith('/billing/cancel', {
      reason: 'Budget review',
    }, { headers: scopedRequestHeaders('tenant') })
  })

  it('previews and explicitly confirms network billing transitions with the API contract', async () => {
    const request = vi.spyOn(apiClient, 'get').mockResolvedValue({
      data: {
        status: true,
        data: {
          parent_tenant_id: 'tenant-1',
          billing_mode: 'centralized',
          parent_subscription: subscription,
          network_allowance: {
            branch_limit: null,
            member_limit: null,
            branches_covered: 1,
            total_network_branches: 1,
            remaining_branch_allowance: null,
          },
          branches: [networkBranch],
        },
      },
    } as AxiosResponse)
    await expect(getNetworkBilling()).resolves.toMatchObject({
      billing_mode: 'centralized',
      network_allowance: { branch_limit: null, branches_covered: 1, remaining_branch_allowance: null }, 
      branches: [{ name: 'North campus', branch_subscription: { status: 'covered' } }],
    })

    request.mockRestore()
    const post = vi.spyOn(apiClient, 'post')
      .mockResolvedValueOnce({
        data: {
          status: true,
          data: {
            is_noop: false,
            current_mode: 'centralized',
            target_mode: 'independent',
            consequences: {
              summary: 'Each branch will pay independently.',
              parent_responsibility: 'The parent retains network access.',
              branch_responsibility: 'Branches subscribe independently.',
              double_billing_protection: 'Current coverage remains through its period.',
              effective_date: 'Immediate policy change.',
            },
            affected_branches_count: 1,
            affected_branches: [networkBranch],
            parent_plan: 'Network Essential',
            requires_confirmation: true,
          },
        },
      } as AxiosResponse)
      .mockResolvedValueOnce({
        data: {
          status: true,
          data: {
            status: true,
            billing_mode: 'independent',
            message: 'Successfully transitioned to independent network billing.',
          },
        },
      } as AxiosResponse)

    await expect(previewNetworkBillingTransition('independent')).resolves.toMatchObject({
      requires_confirmation: true,
      affected_branches_count: 1,
    })
    await expect(confirmNetworkBillingTransition('independent', 'Confirmed by board')).resolves.toMatchObject({
      billing_mode: 'independent',
    })
    expect(post).toHaveBeenNthCalledWith(1, '/billing/networkPreviewTransition', {
      target_mode: 'independent',
    }, { headers: scopedRequestHeaders('tenant') })
    expect(post).toHaveBeenNthCalledWith(2, '/billing/networkConfirmTransition', {
      target_mode: 'independent',
      confirm: true,
      notes: 'Confirmed by board',
    }, { headers: scopedRequestHeaders('tenant') })
  })

  it('creates an administrator invitation inside the child tenant', async () => {
    const post = vi.spyOn(apiClient, 'post').mockResolvedValue({
      data: {
        status: true,
        data: {
          branch_tenant_id: 'tenant-branch',
          email: 'admin@example.com',
          role: 'fellowship_admin',
          invitation_created: true,
          email_sent: false,
          expires_at: '2026-12-08 12:00:00',
          invitation_link: 'http://localhost:5173/accept-invitation?token=local-token',
          invitation_token: 'local-token',
          message: 'Invitation created; email delivery is not configured or failed',
        },
      },
    } as AxiosResponse)

    await expect(inviteNetworkBranchAdministrator('tenant-branch', ' admin@example.com ')).resolves.toMatchObject({
      branch_tenant_id: 'tenant-branch',
      email: 'admin@example.com',
      role: 'fellowship_admin',
      invitation_created: true,
      email_sent: false,
      invitation_token: 'local-token',
    })
    expect(post).toHaveBeenCalledWith('/billing/inviteBranchAdministrator', {
      branch_tenant_id: 'tenant-branch',
      email: 'admin@example.com',
    }, { headers: scopedRequestHeaders('tenant') })
  })

  it('explicitly confirms standalone branch conversion and validates preservation guarantees', async () => {
    const post = vi.spyOn(apiClient, 'post').mockResolvedValue({
      data: {
        status: true,
        data: {
          detachment_id: 'detach-1',
          parent_tenant_id: 'tenant-parent',
          tenant_id: 'tenant-branch',
          organization_name: 'North campus',
          organization_slug: 'north-campus',
          administrator_user_id: 'branch-admin-1',
          administrator_name: 'Branch Administrator',
          plan_key: 'growth',
          monthly_price: 3000,
          subscription_status: 'active',
          requires_checkout: false,
          preserved: {
            tenant_id_unchanged: true,
            members_events_finance_attendance_and_other_tenant_records: true,
            historical_parent_relationship: true,
            payment_references_and_paid_through_dates: true,
          },
          message: 'Branch converted into a standalone organization.',
        },
      },
    } as AxiosResponse)

    await expect(detachNetworkBranch('tenant-branch', 'growth', 'Approved by board')).resolves.toMatchObject({
      tenant_id: 'tenant-branch',
      plan_key: 'growth',
      monthly_price: 3000,
      requires_checkout: false,
      preserved: {
        tenant_id_unchanged: true,
        members_events_finance_attendance_and_other_tenant_records: true,
        historical_parent_relationship: true,
      },
    })
    expect(post).toHaveBeenCalledWith('/billing/detachBranch', {
      branch_tenant_id: 'tenant-branch',
      standalone_plan_key: 'growth',
      confirm: true,
      notes: 'Approved by board',
    }, { headers: scopedRequestHeaders('tenant') })
  })

  it('treats the live API zero member limit as unlimited', async () => {
    vi.spyOn(apiClient, 'get').mockResolvedValue({
      data: {
        status: true,
        data: {
          plans: [{ ...plan, member_limit: 0 }],
          currency: 'NGN',
          gateway: 'bachs',
          bachs_environment: 'production',
          trial_duration_days: 30,
          annual_discount_percentage: 12,
        },
      },
    } as AxiosResponse)
    await expect(getBillingPlans()).resolves.toMatchObject({
      plans: [{ member_limit: null, features: expect.arrayContaining(['Unlimited members']) }],
      gateway_environment: 'production',
    })
  })

  it('accepts the backend safe expired fallback when no subscription row exists', async () => {
    vi.spyOn(apiClient, 'get').mockResolvedValue({
      data: {
        status: true,
        data: {
          subscription_id: '',
          tenant_id: 'tenant-without-subscription',
          plan_id: 'starter',
          plan_key: 'starter',
          plan_name: 'Starter',
          status: 'expired',
          raw_status: 'expired',
          billing_frequency: 'monthly',
          currency: 'NGN',
          gateway: 'bachs',
          trial_ends_at: null,
          current_period_end: null,
          days_remaining: 0,
          hours_remaining: 0,
          is_trial: false,
          is_active: false,
          is_expired: true,
          is_final_warning: false,
          cancel_at_period_end: false,
          entitlements: {
            plan_key: 'starter',
            plan_name: 'Starter',
            category: 'individual',
            subscription_status: 'expired',
            additional_branches: { current: 0, limit: 0, remaining: 0, can_create: false },
            members: { current: 0, limit: null, remaining: null, can_add: false },
            email_automated_limit: null,
            email_automated_current: 0,
            bulk_email_enabled: true,
          },
          trial: { granted: false, is_active: false, is_final_warning: false, started_at: null, ends_at: null, days_remaining: 0, hours_remaining: 0 },
          current_period: { starts_at: null, ends_at: null, is_active: false },
        },
      },
    } as AxiosResponse)
    await expect(getBillingStatus()).resolves.toMatchObject({
      subscription_id: '',
      status: 'expired',
      is_expired: true,
      plan_key: 'starter',
      plan_details: null,
    })
  })

  it('propagates billing access and network failures', async () => {
    vi.spyOn(apiClient, 'get').mockRejectedValue(new Error('Billing access denied'))
    await expect(getBillingStatus()).rejects.toThrow('Billing access denied')
    await expect(getBillingHistory()).rejects.toThrow('Billing access denied')
  })
})
