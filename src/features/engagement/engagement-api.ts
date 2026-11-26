import { apiClient, scopedRequestHeaders } from '../../shared/api/api-client'
import { unwrapApiResponse } from '../../shared/api/api-response'

export const engagementQueryKey = ['tenant-engagement'] as const
export const announcementsQueryKey = [...engagementQueryKey, 'announcements'] as const
export const notificationsQueryKey = [...engagementQueryKey, 'notifications'] as const
export const followUpsQueryKey = [...engagementQueryKey, 'follow-ups'] as const

export type FollowUpStatus = 'draft' | 'active' | 'paused' | 'completed' | 'archived'
export type FollowUpChannel = 'email' | 'sms'
export type FollowUpTrigger =
  | 'manual'
  | 'scheduled'
  | 'new_member'
  | 'inactive_member'
  | 'birthday'
  | 'event_attended'
  | 'new_month'
  | 'new_year'

export interface Announcement {
  announcement_id: string
  title: string
  content: string
  target_audience: string | null
  status: string
  created_at: string | null
  updated_at: string | null
}

export interface NotificationRecord {
  notification_id: string
  title: string
  message: string
  type: string
  is_read: boolean
  created_at: string | null
  updated_at: string | null
}

export interface FollowUpStep {
  step_id: string
  step_order: number
  delay_amount: number
  delay_unit: string
  message_template: string
  is_active: boolean
}

export interface FollowUpCampaign {
  campaign_id: string
  branch_id: string | null
  name: string
  description: string | null
  audience_type: string
  status: FollowUpStatus
  channel: FollowUpChannel
  trigger_type: FollowUpTrigger
  trigger_config: unknown
  schedule_type: string
  scheduled_at: string | null
  timezone: string
  created_at: string | null
  steps_count: number
  executions_count: number
  last_activity_at: string | null
  delivered_count: number
  failed_count: number
  delivery_rate: number
}

export interface FollowUpExecution {
  execution_id: string
  status: string
  member_name: string
  message_template: string | null
  created_at: string | null
  scheduled_at: string | null
  delivered_at: string | null
  failure_reason: string | null
}

export interface FollowUpAnalytics {
  total_executions: number
  scheduled: number
  processing: number
  sent: number
  delivered: number
  failed: number
  cancelled: number
  skipped: number
  retry_count: number
  delivery_rate: number
  failure_rate: number
}

export interface FollowUpCampaignPage {
  campaigns: FollowUpCampaign[]
  pagination: { page: number; limit: number; total: number; pages: number }
}

export interface FollowUpCampaignDetails {
  campaign: FollowUpCampaign
  audience: Record<string, unknown> | null
  steps: FollowUpStep[]
  executions: FollowUpExecution[]
  analytics: FollowUpAnalytics
}

export interface FollowUpCampaignInput {
  name: string
  description: string
  audience_type: 'single' | 'selected'
  schedule_type: 'immediate' | 'scheduled'
  scheduled_at: string | null
  timezone: string
  status: 'draft'
  channel: FollowUpChannel
  trigger_type: FollowUpTrigger
  trigger_config: Record<string, unknown>
  audience: { member_id?: string; selected_member_ids?: string[] }
  steps: Array<{
    step_order: number
    delay_amount: number
    delay_unit: 'minutes' | 'hours' | 'days' | 'weeks'
    message_template: string
    is_active: boolean
  }>
}

export interface FollowUpCampaignUpdate {
  name?: string
  description?: string
  channel?: FollowUpChannel
  trigger_type?: FollowUpTrigger
  trigger_config?: Record<string, unknown>
  schedule_type?: 'immediate' | 'scheduled'
  scheduled_at?: string | null
  timezone?: string
  steps?: FollowUpCampaignInput['steps']
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function record(value: unknown, label: string): Record<string, unknown> {
  if (!isRecord(value)) throw new Error(`The API returned an invalid ${label}.`)
  return value
}

function requiredString(value: unknown, label: string): string {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new Error(`The API returned an invalid ${label}.`)
  }
  return value
}

function optionalString(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value : null
}

function numberValue(value: unknown, label: string): number {
  const parsed = typeof value === 'number' ? value : Number(value)
  if (value === null || value === undefined || value === '' || !Number.isFinite(parsed)) {
    throw new Error(`The API returned an invalid ${label}.`)
  }
  return parsed
}

function list(value: unknown, label: string): unknown[] {
  if (!Array.isArray(value)) throw new Error(`The API returned an invalid ${label}.`)
  return value
}

function parseAnnouncement(value: unknown): Announcement {
  const announcement = record(value, 'announcement')
  return {
    announcement_id: requiredString(announcement.announcement_id, 'announcement ID'),
    title: requiredString(announcement.title, 'announcement title'),
    content: typeof announcement.content === 'string' ? announcement.content : '',
    target_audience: optionalString(announcement.target_audience),
    status: typeof announcement.status === 'string' ? announcement.status : 'published',
    created_at: optionalString(announcement.created_at),
    updated_at: optionalString(announcement.updated_at),
  }
}

function parseNotification(value: unknown): NotificationRecord {
  const notification = record(value, 'notification')
  const readValue = notification.is_read
  return {
    notification_id: requiredString(notification.notification_id, 'notification ID'),
    title: requiredString(notification.title, 'notification title'),
    message: typeof notification.message === 'string' ? notification.message : '',
    type: typeof notification.type === 'string' ? notification.type : 'general',
    is_read: readValue === true || readValue === 1 || readValue === '1',
    created_at: optionalString(notification.created_at),
    updated_at: optionalString(notification.updated_at),
  }
}

const followUpStatuses: FollowUpStatus[] = ['draft', 'active', 'paused', 'completed', 'archived']
const followUpTriggers: FollowUpTrigger[] = [
  'manual',
  'scheduled',
  'new_member',
  'inactive_member',
  'birthday',
  'event_attended',
  'new_month',
  'new_year',
]

function parseCampaign(value: unknown): FollowUpCampaign {
  const campaign = record(value, 'follow-up campaign')
  const status = requiredString(campaign.status, 'campaign status')
  const trigger = requiredString(campaign.trigger_type, 'campaign trigger')
  if (!followUpStatuses.includes(status as FollowUpStatus)) {
    throw new Error('The API returned an unsupported follow-up campaign status.')
  }
  if (!followUpTriggers.includes(trigger as FollowUpTrigger)) {
    throw new Error('The API returned an unsupported follow-up trigger.')
  }
  const channel = requiredString(campaign.channel ?? 'email', 'campaign channel')
  if (channel !== 'email' && channel !== 'sms') {
    throw new Error('The API returned an unsupported follow-up campaign channel.')
  }
  return {
    campaign_id: requiredString(campaign.campaign_id, 'campaign ID'),
    branch_id: optionalString(campaign.branch_id),
    name: requiredString(campaign.name, 'campaign name'),
    description: optionalString(campaign.description),
    audience_type: typeof campaign.audience_type === 'string' ? campaign.audience_type : 'selected',
    status: status as FollowUpStatus,
    channel,
    trigger_type: trigger as FollowUpTrigger,
    trigger_config: campaign.trigger_config ?? null,
    schedule_type: typeof campaign.schedule_type === 'string' ? campaign.schedule_type : 'immediate',
    scheduled_at: optionalString(campaign.scheduled_at),
    timezone: typeof campaign.timezone === 'string' ? campaign.timezone : 'UTC',
    created_at: optionalString(campaign.created_at),
    steps_count: numberValue(campaign.steps_count ?? 0, 'campaign step count'),
    executions_count: numberValue(campaign.executions_count ?? 0, 'campaign execution count'),
    last_activity_at: optionalString(campaign.last_activity_at),
    delivered_count: numberValue(campaign.delivered_count ?? 0, 'delivered execution count'),
    failed_count: numberValue(campaign.failed_count ?? 0, 'failed execution count'),
    delivery_rate: numberValue(campaign.delivery_rate ?? 0, 'campaign delivery rate'),
  }
}

function parseCampaignStep(value: unknown): FollowUpStep {
  const step = record(value, 'follow-up step')
  return {
    step_id: typeof step.step_id === 'string' ? step.step_id : '',
    step_order: numberValue(step.step_order, 'follow-up step order'),
    delay_amount: numberValue(step.delay_amount, 'follow-up step delay'),
    delay_unit: typeof step.delay_unit === 'string' ? step.delay_unit : 'minutes',
    message_template: requiredString(step.message_template, 'follow-up message template'),
    is_active: step.is_active === true || step.is_active === 1 || step.is_active === '1',
  }
}

function parseExecution(value: unknown): FollowUpExecution {
  const execution = record(value, 'follow-up execution')
  const name = [execution.first_name, execution.last_name]
    .filter((part): part is string => typeof part === 'string' && part.trim() !== '')
    .join(' ')
  return {
    execution_id: requiredString(execution.execution_id, 'execution ID'),
    status: requiredString(execution.status, 'execution status'),
    member_name: name || 'Member',
    message_template: optionalString(execution.message_template),
    created_at: optionalString(execution.created_at),
    scheduled_at: optionalString(execution.scheduled_at),
    delivered_at: optionalString(execution.delivered_at),
    failure_reason: optionalString(execution.failure_reason),
  }
}

function parseAnalytics(value: unknown): FollowUpAnalytics {
  const analytics = record(value, 'follow-up analytics')
  return {
    total_executions: numberValue(analytics.total_executions, 'total execution count'),
    scheduled: numberValue(analytics.scheduled, 'scheduled execution count'),
    processing: numberValue(analytics.processing, 'processing execution count'),
    sent: numberValue(analytics.sent, 'sent execution count'),
    delivered: numberValue(analytics.delivered, 'delivered execution count'),
    failed: numberValue(analytics.failed, 'failed execution count'),
    cancelled: numberValue(analytics.cancelled, 'cancelled execution count'),
    skipped: numberValue(analytics.skipped, 'skipped execution count'),
    retry_count: numberValue(analytics.retry_count, 'execution retry count'),
    delivery_rate: numberValue(analytics.delivery_rate, 'delivery rate'),
    failure_rate: numberValue(analytics.failure_rate, 'failure rate'),
  }
}

export async function getAnnouncements(): Promise<Announcement[]> {
  const response = await apiClient.get('/notifications/announcements', {
    headers: scopedRequestHeaders('tenant'),
  })
  return list(unwrapApiResponse(response), 'announcement list').map(parseAnnouncement)
}

export async function getNotifications(): Promise<NotificationRecord[]> {
  const response = await apiClient.get('/notifications', {
    headers: scopedRequestHeaders('tenant'),
  })
  return list(unwrapApiResponse(response), 'notification list').map(parseNotification)
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  await apiClient.post(
    `/notifications/read/${encodeURIComponent(notificationId)}`,
    {},
    { headers: scopedRequestHeaders('tenant') },
  )
}

export async function markAllNotificationsRead(): Promise<void> {
  await apiClient.post('/notifications/readAll', {}, {
    headers: scopedRequestHeaders('tenant'),
  })
}

export async function getFollowUpCampaigns(input: {
  page: number
  limit: number
  status: FollowUpStatus | 'all'
  branchId: string
}): Promise<FollowUpCampaignPage> {
  const response = await apiClient.get('/members/followUps', {
    headers: scopedRequestHeaders('tenant', input.branchId),
    params: {
      page: input.page,
      limit: input.limit,
      ...(input.status === 'all' ? {} : { status: input.status }),
    },
  })
  const data = record(unwrapApiResponse(response), 'follow-up campaign page')
  const pagination = record(data.pagination, 'follow-up pagination')
  const page = numberValue(pagination.page, 'follow-up page')
  const limit = numberValue(pagination.limit, 'follow-up page size')
  const total = numberValue(pagination.total, 'follow-up total count')
  const pages = numberValue(pagination.pages, 'follow-up page count')
  return {
    campaigns: list(data.campaigns, 'follow-up campaign list').map(parseCampaign),
    pagination: { page, limit, total, pages },
  }
}

export async function getFollowUpCampaign(
  campaignId: string,
  branchId: string,
): Promise<FollowUpCampaignDetails> {
  const response = await apiClient.get(
    `/members/followUp/${encodeURIComponent(campaignId)}`,
    { headers: scopedRequestHeaders('tenant', branchId) },
  )
  const data = record(unwrapApiResponse(response), 'follow-up campaign details')
  const audienceValue = data.audience
  return {
    campaign: parseCampaign(data.campaign),
    audience: isRecord(audienceValue) ? audienceValue : null,
    steps: list(data.steps, 'follow-up steps').map(parseCampaignStep),
    executions: list(data.executions, 'follow-up executions').map(parseExecution),
    analytics: parseAnalytics(data.analytics),
  }
}

export async function getFollowUpAnalytics(
  campaignId: string,
  branchId: string,
): Promise<FollowUpAnalytics> {
  const response = await apiClient.get(
    `/members/followUpAnalytics/${encodeURIComponent(campaignId)}`,
    { headers: scopedRequestHeaders('tenant', branchId) },
  )
  return parseAnalytics(unwrapApiResponse(response))
}

export async function createFollowUpCampaign(
  input: FollowUpCampaignInput,
  branchId: string,
): Promise<{ campaign_id: string; status: FollowUpStatus; channel: FollowUpChannel }> {
  const response = await apiClient.post('/members/followUp', input, {
    headers: scopedRequestHeaders('tenant', branchId),
  })
  const data = record(unwrapApiResponse(response), 'created follow-up campaign')
  const status = requiredString(data.status, 'created campaign status')
  if (!followUpStatuses.includes(status as FollowUpStatus)) {
    throw new Error('The API returned an unsupported created campaign status.')
  }
  return {
    campaign_id: requiredString(data.campaign_id, 'created campaign ID'),
    status: status as FollowUpStatus,
    channel: input.channel,
  }
}

export async function updateFollowUpCampaign(
  campaignId: string,
  input: FollowUpCampaignUpdate,
  branchId: string,
): Promise<void> {
  await apiClient.post(
    `/members/updateFollowUp/${encodeURIComponent(campaignId)}`,
    input,
    { headers: scopedRequestHeaders('tenant', branchId) },
  )
}

export async function transitionFollowUpCampaign(
  campaignId: string,
  action: 'activate' | 'pause' | 'archive',
  branchId: string,
): Promise<void> {
  await apiClient.post(
    `/members/${action}FollowUp/${encodeURIComponent(campaignId)}`,
    {},
    { headers: scopedRequestHeaders('tenant', branchId) },
  )
}
