import type { AxiosResponse } from 'axios'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { apiClient, scopedRequestHeaders } from '../../shared/api/api-client'
import {
  createFollowUpCampaign,
  getAnnouncements,
  getFollowUpCampaign,
  getFollowUpAnalytics,
  getFollowUpCampaigns,
  getNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  transitionFollowUpCampaign,
  updateFollowUpCampaign,
} from './engagement-api'

describe('engagement API contracts', () => {
  afterEach(() => vi.restoreAllMocks())

  it('loads published announcements and tenant-scoped notifications', async () => {
    const request = vi.spyOn(apiClient, 'get')
      .mockResolvedValueOnce({
        data: { status: true, data: [{
          announcement_id: 'announcement-1',
          title: 'Sunday service',
          content: 'Join us this weekend.',
          target_audience: 'all',
          status: 'published',
          created_at: '2026-11-16 10:00:00',
          updated_at: '2026-11-16 10:00:00',
        }] },
      } as AxiosResponse)
      .mockResolvedValueOnce({
        data: { status: true, data: [{
          notification_id: 'note-1',
          title: 'Budget update',
          message: 'A request needs attention.',
          type: 'approval',
          is_read: '0',
          created_at: '2026-11-16 10:00:00',
          updated_at: '2026-11-16 10:00:00',
        }] },
      } as AxiosResponse)

    await expect(getAnnouncements()).resolves.toMatchObject([
      { announcement_id: 'announcement-1', status: 'published', title: 'Sunday service' },
    ])
    await expect(getNotifications()).resolves.toMatchObject([
      { notification_id: 'note-1', is_read: false, type: 'approval' },
    ])
    expect(request).toHaveBeenNthCalledWith(1, '/notifications/announcements', {
      headers: scopedRequestHeaders('tenant'),
    })
    expect(request).toHaveBeenNthCalledWith(2, '/notifications', {
      headers: scopedRequestHeaders('tenant'),
    })
  })

  it('marks one notification or all notifications read using the authenticated tenant', async () => {
    const request = vi.spyOn(apiClient, 'post').mockResolvedValue({ data: { status: true } } as AxiosResponse)

    await markNotificationRead('note/123')
    await markAllNotificationsRead()

    expect(request).toHaveBeenNthCalledWith(1, '/notifications/read/note%2F123', {}, {
      headers: scopedRequestHeaders('tenant'),
    })
    expect(request).toHaveBeenNthCalledWith(2, '/notifications/readAll', {}, {
      headers: scopedRequestHeaders('tenant'),
    })
  })

  it('requests branch-scoped follow-up pagination and supported status filters', async () => {
    const request = vi.spyOn(apiClient, 'get').mockResolvedValue({
      data: { status: true, data: {
        campaigns: [{
          campaign_id: 'campaign-1',
          branch_id: 'branch-1',
          name: 'New member welcome',
          status: 'draft',
          trigger_type: 'new_member',
          steps_count: '1',
          executions_count: '0',
          delivered_count: '0',
          failed_count: '0',
          delivery_rate: 0,
        }],
        pagination: { page: 2, limit: 25, total: 26, pages: 2 },
      } },
    } as AxiosResponse)

    await expect(getFollowUpCampaigns({
      page: 2,
      limit: 25,
      status: 'draft',
      branchId: 'branch-1',
    })).resolves.toMatchObject({
      campaigns: [{ campaign_id: 'campaign-1', steps_count: 1, status: 'draft' }],
      pagination: { page: 2, limit: 25, total: 26, pages: 2 },
    })
    expect(request).toHaveBeenCalledWith('/members/followUps', {
      headers: scopedRequestHeaders('tenant', 'branch-1'),
      params: { page: 2, limit: 25, status: 'draft' },
    })
  })

  it('parses campaign details and server-derived analytics', async () => {
    vi.spyOn(apiClient, 'get').mockResolvedValue({
      data: { status: true, data: {
        campaign: {
          campaign_id: 'campaign-1',
          name: 'Inactive members',
          branch_id: 'branch-1',
          status: 'active',
          trigger_type: 'inactive_member',
          trigger_config: { days_inactive: 30 },
        },
        audience: { audience_type: 'selected', selected_member_ids: '["member-1"]' },
        steps: [{
          step_id: 'step-1',
          step_order: 1,
          delay_amount: 0,
          delay_unit: 'minutes',
          message_template: 'Checking in, {first_name}.',
          is_active: 1,
        }],
        executions: [{
          execution_id: 'execution-1',
          status: 'delivered',
          first_name: 'Ada',
          last_name: 'Member',
          created_at: '2026-11-16 10:00:00',
        }],
        analytics: {
          total_executions: 1,
          scheduled: 0,
          processing: 0,
          sent: 0,
          delivered: 1,
          failed: 0,
          cancelled: 0,
          skipped: 0,
          retry_count: 0,
          delivery_rate: 100,
          failure_rate: 0,
        },
      } },
    } as AxiosResponse)

    await expect(getFollowUpCampaign('campaign-1', 'branch-1')).resolves.toMatchObject({
      campaign: { campaign_id: 'campaign-1', status: 'active' },
      steps: [{ message_template: 'Checking in, {first_name}.', is_active: true }],
      executions: [{ member_name: 'Ada Member', status: 'delivered' }],
      analytics: { delivered: 1, delivery_rate: 100 },
    })
  })

  it('requests branch-checked aggregate follow-up analytics without loading execution history', async () => {
    const request = vi.spyOn(apiClient, 'get').mockResolvedValue({
      data: { status: true, data: {
        campaign_id: 'campaign-1',
        tenant_id: 'tenant-1',
        total_executions: 8,
        scheduled: 1,
        processing: 0,
        sent: 1,
        delivered: 5,
        failed: 1,
        cancelled: 0,
        skipped: 0,
        retry_count: 2,
        eligible_delivery_attempts: 7,
        delivery_rate: 71.43,
        failure_rate: 14.29,
        delivery_rate_percent: '71.43%',
        failure_rate_percent: '14.29%',
      } },
    } as AxiosResponse)

    await expect(getFollowUpAnalytics('campaign/1', 'branch-1')).resolves.toMatchObject({
      total_executions: 8,
      delivered: 5,
      delivery_rate: 71.43,
      failure_rate: 14.29,
    })
    expect(request).toHaveBeenCalledWith('/members/followUpAnalytics/campaign%2F1', {
      headers: scopedRequestHeaders('tenant', 'branch-1'),
    })
  })

  it('creates only the supplied draft campaign contract and branch scope', async () => {
    const request = vi.spyOn(apiClient, 'post').mockResolvedValue({
      data: { status: true, data: { campaign_id: 'campaign-2', status: 'draft', channel: 'email' } },
    } as AxiosResponse)
    const input = {
      name: 'New member welcome',
      description: '',
      audience_type: 'selected' as const,
      schedule_type: 'immediate' as const,
      scheduled_at: null,
      timezone: 'Africa/Lagos',
      status: 'draft' as const,
      channel: 'email' as const,
      trigger_type: 'new_member' as const,
      trigger_config: {},
      audience: { selected_member_ids: ['member-1'] },
      steps: [{
        step_order: 1,
        delay_amount: 0,
        delay_unit: 'minutes' as const,
        message_template: 'Welcome, {first_name}.',
        is_active: true,
      }],
    }

    await expect(createFollowUpCampaign(input, 'branch-1')).resolves.toEqual({
      campaign_id: 'campaign-2',
      status: 'draft',
      channel: 'email',
    })
    expect(request).toHaveBeenCalledWith('/members/followUp', input, {
      headers: scopedRequestHeaders('tenant', 'branch-1'),
    })
  })

  it('updates and transitions campaigns only through inspected action routes', async () => {
    const request = vi.spyOn(apiClient, 'post').mockResolvedValue({ data: { status: true } } as AxiosResponse)

    await updateFollowUpCampaign('campaign/1', { name: 'Updated name' }, 'branch-1')
    await transitionFollowUpCampaign('campaign-1', 'activate', 'branch-1')
    await transitionFollowUpCampaign('campaign-1', 'pause', 'branch-1')
    await transitionFollowUpCampaign('campaign-1', 'archive', 'branch-1')

    expect(request).toHaveBeenNthCalledWith(1, '/members/updateFollowUp/campaign%2F1', { name: 'Updated name' }, {
      headers: scopedRequestHeaders('tenant', 'branch-1'),
    })
    expect(request).toHaveBeenNthCalledWith(2, '/members/activateFollowUp/campaign-1', {}, {
      headers: scopedRequestHeaders('tenant', 'branch-1'),
    })
    expect(request).toHaveBeenNthCalledWith(3, '/members/pauseFollowUp/campaign-1', {}, {
      headers: scopedRequestHeaders('tenant', 'branch-1'),
    })
    expect(request).toHaveBeenNthCalledWith(4, '/members/archiveFollowUp/campaign-1', {}, {
      headers: scopedRequestHeaders('tenant', 'branch-1'),
    })
  })

  it('rejects malformed announcement and campaign response shapes', async () => {
    vi.spyOn(apiClient, 'get').mockResolvedValue({
      data: { status: true, data: [{ title: 'Missing public ID', content: 'Body' }] },
    } as AxiosResponse)
    await expect(getAnnouncements()).rejects.toThrow('The API returned an invalid announcement ID.')

    vi.mocked(apiClient.get).mockResolvedValue({
      data: { status: true, data: { campaigns: [], pagination: { page: 1, limit: 25, total: 0, pages: 1 } } },
    } as AxiosResponse)
    await expect(getFollowUpCampaigns({ page: 1, limit: 25, status: 'all', branchId: '' })).resolves.toMatchObject({
      campaigns: [],
    })
  })
})
