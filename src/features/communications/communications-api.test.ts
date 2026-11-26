import type { AxiosResponse } from 'axios'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { apiClient, scopedRequestHeaders } from '../../shared/api/api-client'
import {
  getCommunicationChannels,
  getCommunicationUsage,
  getSmsHistory,
  sendEmail,
} from './communications-api'

describe('communications API contracts', () => {
  afterEach(() => vi.restoreAllMocks())

  it('parses configured channel state without claiming WhatsApp dispatch support', async () => {
    const request = vi.spyOn(apiClient, 'get').mockResolvedValue({
      data: { status: true, data: {
        whatsapp: {
          configured: true,
          provider: 'meta_cloud',
          onboarding_status: 'connected',
          is_active: 1,
          phone_number: '+2348012345678',
        },
        sms: {
          configured: true,
          provider: 'httpsms',
          is_enabled: true,
          sender_id: '+2348098765432',
        },
      } },
    } as AxiosResponse)

    await expect(getCommunicationChannels()).resolves.toEqual({
      whatsapp: {
        configured: true,
        provider: 'meta_cloud',
        enabled: true,
        onboarding_status: 'connected',
        phone_number: '+2348012345678',
        sender_identity: null,
      },
      sms: {
        configured: true,
        provider: 'httpsms',
        enabled: true,
        onboarding_status: null,
        phone_number: null,
        sender_identity: '+2348098765432',
      },
    })
    expect(request).toHaveBeenCalledWith('/communication/channels', {
      headers: scopedRequestHeaders('tenant'),
    })
  })

  it('preserves server-provided usage values and requests the selected period', async () => {
    const request = vi.spyOn(apiClient, 'get').mockResolvedValue({
      data: { status: true, data: {
        tenant_id: 'tenant-1',
        period: '2026-11',
        billing_policy: {
          model: 'pay_as_you_go_invoicing',
          wallet_enabled: false,
          prepaid_credits: false,
          automatic_charges_authorized: false,
          statement_status: 'accrued_unbilled',
        },
        summary: {
          total_recipients: 4,
          total_estimated_cost_ngn: 16,
          total_actual_cost_ngn: 16,
          currency: 'NGN',
        },
        channels: [{
          channel: 'sms',
          total_dispatches: 2,
          total_recipients: 4,
          total_estimated_cost: 16,
          total_actual_cost: 16,
          failed_dispatches: 0,
        }],
        recent_records: [{
          usage_id: 'usage-1',
          channel: 'sms',
          recipient_count: 2,
          dispatch_status: 'dispatched',
          delivery_status: 'unknown',
          estimated_cost: '8.00',
          actual_cost: null,
          created_at: '2026-11-16 10:00:00',
        }],
      } },
    } as AxiosResponse)

    await expect(getCommunicationUsage('2026-11')).resolves.toMatchObject({
      summary: { total_recipients: 4, total_actual_cost_ngn: 16, currency: 'NGN' },
      recent_records: [{ estimated_cost: '8.00', actual_cost: null }],
    })
    expect(request).toHaveBeenCalledWith('/communication/usage', {
      headers: scopedRequestHeaders('tenant'),
      params: { period: '2026-11' },
    })
  })

  it('loads SMS history in the selected branch context with a bounded limit', async () => {
    const request = vi.spyOn(apiClient, 'get').mockResolvedValue({
      data: { status: true, data: { messages: [{
        sms_message_id: 'sms-1',
        request_id: 'request-1',
        member_id: 'member-1',
        first_name: 'Ada',
        last_name: 'Member',
        recipient: '+2348000000000',
        message_body: 'Hello',
        provider: 'httpsms',
        status: 'queued',
        created_at: '2026-11-16 10:00:00',
      }] } },
    } as AxiosResponse)

    await expect(getSmsHistory('branch-1', 50)).resolves.toMatchObject([
      { sms_message_id: 'sms-1', member_name: 'Ada Member', status: 'queued' },
    ])
    expect(request).toHaveBeenCalledWith('/members/smsHistory', {
      headers: scopedRequestHeaders('tenant', 'branch-1'),
      params: { limit: 50 },
    })
  })

  it('sends email only to selected members and parses the server dispatch result', async () => {
    const request = vi.spyOn(apiClient, 'post').mockResolvedValue({
      data: { status: true, data: {
        total: 1,
        sent: 1,
        failed: 0,
        results: [{ member_id: 'member-1', member_name: 'Ada Member', email: 'ada@example.test', status: 'sent' }],
      } },
    } as AxiosResponse)
    const input = {
      subject: 'Sunday service',
      message: 'We look forward to seeing you.',
      member_ids: ['member-1'],
    }

    await expect(sendEmail(input, 'branch-1')).resolves.toMatchObject({
      total: 1,
      sent: 1,
      failed: 0,
      results: [{ status: 'sent' }],
    })
    expect(request).toHaveBeenCalledWith('/members/sendEmail', input, {
      headers: scopedRequestHeaders('tenant', 'branch-1'),
    })
  })

  it('rejects malformed dispatch responses instead of fabricating success', async () => {
    vi.spyOn(apiClient, 'post').mockResolvedValue({
      data: { status: true, data: { total: 1, results: [] } },
    } as AxiosResponse)
    await expect(sendEmail({ subject: 'Hello', message: 'Body', member_ids: ['member-1'] }, '')).rejects.toThrow(
      'The API returned an invalid sent email count.',
    )
  })
})
