import { apiClient, scopedRequestHeaders } from '../../shared/api/api-client'
import { unwrapApiResponse } from '../../shared/api/api-response'

export const communicationsQueryKey = ['tenant-communications'] as const
export const communicationUsageQueryKey = [...communicationsQueryKey, 'usage'] as const
export const communicationChannelsQueryKey = [...communicationsQueryKey, 'channels'] as const
export const smsHistoryQueryKey = [...communicationsQueryKey, 'sms-history'] as const

export interface CommunicationChannelStatus {
  configured: boolean
  provider: string | null
  enabled: boolean
  onboarding_status?: string | null
  phone_number?: string | null
  sender_identity?: string | null
}

export interface CommunicationChannels {
  whatsapp: CommunicationChannelStatus
  sms: CommunicationChannelStatus
}

export interface CommunicationUsageChannel {
  channel: string
  total_dispatches: number
  total_recipients: number
  total_estimated_cost: number
  total_actual_cost: number
  failed_dispatches: number
}

export interface CommunicationUsageRecord {
  usage_id: string
  channel: string
  message_category: string | null
  template_name: string | null
  recipient_count: number
  dispatch_status: string
  delivery_status: string
  estimated_cost: string | number | null
  actual_cost: string | number | null
  created_at: string | null
}

export interface CommunicationUsage {
  tenant_id: string
  period: string
  billing_policy: {
    model: string
    wallet_enabled: boolean
    prepaid_credits: boolean
    automatic_charges_authorized: boolean
    statement_status: string
  }
  summary: {
    total_recipients: number
    total_estimated_cost_ngn: number
    total_actual_cost_ngn: number
    currency: string
  }
  channels: CommunicationUsageChannel[]
  recent_records: CommunicationUsageRecord[]
}

export interface SmsHistoryRecord {
  sms_message_id: string
  request_id: string
  member_id: string
  member_name: string
  recipient: string
  message_body: string
  provider: string
  status: string
  error_message: string | null
  created_at: string | null
  sent_at: string | null
  failed_at: string | null
}

export interface EmailDispatchResult {
  total: number
  sent: number
  failed: number
  results: Array<{
    member_id: string
    member_name: string
    email: string
    status: string
    error_message: string | null
  }>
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

function nullableString(value: unknown): string | null {
  return typeof value === 'string' && value.trim() !== '' ? value : null
}

function number(value: unknown, label: string): number {
  const parsed = typeof value === 'number' ? value : Number(value)
  if (value === null || value === undefined || value === '' || !Number.isFinite(parsed)) {
    throw new Error(`The API returned an invalid ${label}.`)
  }
  return parsed
}

function array(value: unknown, label: string): unknown[] {
  if (!Array.isArray(value)) throw new Error(`The API returned an invalid ${label}.`)
  return value
}

function boolean(value: unknown): boolean {
  return value === true || value === 1 || value === '1'
}

function parseChannel(value: unknown, label: string): CommunicationChannelStatus {
  const channel = record(value, label)
  return {
    configured: boolean(channel.configured),
    provider: nullableString(channel.provider),
    enabled: boolean(channel.is_enabled ?? channel.enabled ?? channel.is_active),
    onboarding_status: nullableString(channel.onboarding_status),
    phone_number: nullableString(channel.phone_number),
    sender_identity: nullableString(channel.sender_identity ?? channel.sender_id),
  }
}

export async function getCommunicationChannels(): Promise<CommunicationChannels> {
  const response = await apiClient.get('/communication/channels', {
    headers: scopedRequestHeaders('tenant'),
  })
  const data = record(unwrapApiResponse(response), 'communication channels')
  return {
    whatsapp: parseChannel(data.whatsapp, 'WhatsApp channel'),
    sms: parseChannel(data.sms, 'SMS channel'),
  }
}

export async function getCommunicationUsage(period: string): Promise<CommunicationUsage> {
  const response = await apiClient.get('/communication/usage', {
    headers: scopedRequestHeaders('tenant'),
    params: { period },
  })
  const data = record(unwrapApiResponse(response), 'communication usage')
  const policy = record(data.billing_policy, 'communication billing policy')
  const summary = record(data.summary, 'communication usage summary')
  return {
    tenant_id: string(data.tenant_id, 'usage tenant ID'),
    period: string(data.period, 'usage period'),
    billing_policy: {
      model: string(policy.model, 'usage billing model'),
      wallet_enabled: boolean(policy.wallet_enabled),
      prepaid_credits: boolean(policy.prepaid_credits),
      automatic_charges_authorized: boolean(policy.automatic_charges_authorized),
      statement_status: string(policy.statement_status, 'usage statement status'),
    },
    summary: {
      total_recipients: number(summary.total_recipients, 'usage recipient total'),
      total_estimated_cost_ngn: number(summary.total_estimated_cost_ngn, 'estimated usage cost'),
      total_actual_cost_ngn: number(summary.total_actual_cost_ngn, 'actual usage cost'),
      currency: string(summary.currency, 'usage currency'),
    },
    channels: array(data.channels, 'channel usage').map((item) => {
      const channel = record(item, 'channel usage row')
      return {
        channel: string(channel.channel, 'usage channel'),
        total_dispatches: number(channel.total_dispatches, 'usage dispatch count'),
        total_recipients: number(channel.total_recipients, 'channel recipient count'),
        total_estimated_cost: number(channel.total_estimated_cost, 'channel estimated cost'),
        total_actual_cost: number(channel.total_actual_cost, 'channel actual cost'),
        failed_dispatches: number(channel.failed_dispatches, 'failed dispatch count'),
      }
    }),
    recent_records: array(data.recent_records, 'recent usage records').map((item) => {
      const usage = record(item, 'communication usage record')
      const estimatedCost = usage.estimated_cost
      const actualCost = usage.actual_cost
      return {
        usage_id: string(usage.usage_id, 'usage record ID'),
        channel: string(usage.channel, 'usage record channel'),
        message_category: nullableString(usage.message_category),
        template_name: nullableString(usage.template_name),
        recipient_count: number(usage.recipient_count, 'usage record recipient count'),
        dispatch_status: string(usage.dispatch_status, 'dispatch status'),
        delivery_status: string(usage.delivery_status, 'delivery status'),
        estimated_cost: typeof estimatedCost === 'string' || typeof estimatedCost === 'number'
          ? estimatedCost
          : null,
        actual_cost: typeof actualCost === 'string' || typeof actualCost === 'number'
          ? actualCost
          : null,
        created_at: nullableString(usage.created_at),
      }
    }),
  }
}

export async function getSmsHistory(branchId: string, limit = 50): Promise<SmsHistoryRecord[]> {
  const response = await apiClient.get('/members/smsHistory', {
    headers: scopedRequestHeaders('tenant', branchId),
    params: { limit },
  })
  const data = record(unwrapApiResponse(response), 'SMS history')
  return array(data.messages, 'SMS message list').map((item) => {
    const message = record(item, 'SMS message')
    return {
      sms_message_id: string(message.sms_message_id, 'SMS message ID'),
      request_id: string(message.request_id, 'SMS request ID'),
      member_id: string(message.member_id, 'SMS member ID'),
      member_name: [message.first_name, message.last_name]
        .filter((name): name is string => typeof name === 'string' && name.trim() !== '')
        .join(' ') || 'Member',
      recipient: typeof message.recipient === 'string' ? message.recipient : '',
      message_body: typeof message.message_body === 'string' ? message.message_body : '',
      provider: string(message.provider, 'SMS provider'),
      status: string(message.status, 'SMS status'),
      error_message: nullableString(message.error_message),
      created_at: nullableString(message.created_at),
      sent_at: nullableString(message.sent_at),
      failed_at: nullableString(message.failed_at),
    }
  })
}

export async function sendEmail(
  input: { subject: string; message: string; member_ids: string[] },
  branchId: string,
): Promise<EmailDispatchResult> {
  const response = await apiClient.post('/members/sendEmail', input, {
    headers: scopedRequestHeaders('tenant', branchId),
  })
  const data = record(unwrapApiResponse(response), 'email dispatch result')
  return {
    total: number(data.total, 'email recipient count'),
    sent: number(data.sent, 'sent email count'),
    failed: number(data.failed, 'failed email count'),
    results: array(data.results, 'email result list').map((item) => {
      const result = record(item, 'email recipient result')
      return {
        member_id: typeof result.member_id === 'string' ? result.member_id : '',
        member_name: typeof result.member_name === 'string' ? result.member_name : 'Member',
        email: typeof result.email === 'string' ? result.email : '',
        status: string(result.status, 'email delivery status'),
        error_message: nullableString(result.error_message),
      }
    }),
  }
}

