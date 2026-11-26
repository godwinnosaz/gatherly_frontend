import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ApiError } from '../../shared/api/api-error'
import { useTenantAuth } from '../../shared/auth/AuthProviders'
import { Badge } from '../../shared/components/Badge'
import { Button } from '../../shared/components/Button'
import { EmptyState, ErrorState, LoadingIndicator } from '../../shared/components/Feedback'
import { Input, Select } from '../../shared/components/FormControls'
import { Modal } from '../../shared/components/Modal'
import { PageHeader } from '../../shared/components/PageHeader'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../../shared/components/Table'
import {
  getMemberBranches,
  getMembers,
  membersQueryKey,
} from '../members/members-api'
import {
  createFollowUpCampaign,
  followUpsQueryKey,
  getFollowUpCampaign,
  markAllNotificationsRead,
  markNotificationRead,
  notificationsQueryKey,
  transitionFollowUpCampaign,
  updateFollowUpCampaign,
  type Announcement,
  type FollowUpCampaign,
  type FollowUpCampaignDetails,
  type FollowUpCampaignInput,
  type FollowUpCampaignUpdate,
  type FollowUpChannel,
  type FollowUpStatus,
  type FollowUpTrigger,
  type NotificationRecord,
} from './engagement-api'
import { useAnnouncements, useFollowUpCampaigns, useNotifications } from './use-engagement'

const followUpViewRoles = ['super_admin', 'pastor', 'fellowship_admin', 'department_leader']
const followUpCreateRoles = ['super_admin', 'pastor', 'fellowship_admin']
const followUpUpdateRoles = ['super_admin', 'pastor', 'fellowship_admin']
const followUpArchiveRoles = ['super_admin', 'fellowship_admin']
const organizationWideRoles = ['platform_admin', 'super_admin', 'pastor']
const campaignStatuses: FollowUpStatus[] = ['draft', 'active', 'paused', 'completed', 'archived']
const campaignTriggers: FollowUpTrigger[] = [
  'manual',
  'new_member',
  'inactive_member',
  'birthday',
  'event_attended',
  'scheduled',
  'new_month',
  'new_year',
]

function errorText(error: unknown): string {
  if (error instanceof ApiError) return error.message
  return error instanceof Error ? error.message : 'The request could not be completed.'
}

function formatDate(value: string | null | undefined): string {
  if (!value) return 'Not scheduled'
  const parsed = new Date(value.replace(' ', 'T'))
  return Number.isNaN(parsed.getTime()) ? value : parsed.toLocaleString()
}

function titleCase(value: string): string {
  return value.replace(/_/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase())
}

function AnnouncementPanel() {
  const announcementsQuery = useAnnouncements()
  const [search, setSearch] = useState('')
  const announcements = announcementsQuery.data ?? []
  const filtered = announcements.filter((announcement) =>
    `${announcement.title} ${announcement.content}`.toLowerCase().includes(search.trim().toLowerCase()),
  )

  return (
    <section className="engagement-panel" aria-label="Published announcements">
      <div className="engagement-panel-heading">
        <div>
          <h2>Announcements</h2>
          <p>Published announcements returned for your organization.</p>
        </div>
        <Input
          id="announcement-search"
          label="Search loaded announcements"
          onChange={(event) => setSearch(event.target.value)}
          value={search}
        />
      </div>
      {announcementsQuery.error ? (
        <ErrorState
          title="Unable to load announcements"
          message={errorText(announcementsQuery.error)}
          action={<Button onClick={() => void announcementsQuery.refetch()} type="button" variant="secondary">Retry announcements</Button>}
        />
      ) : announcementsQuery.isLoading ? (
        <LoadingIndicator label="Loading announcements" />
      ) : filtered.length === 0 ? (
        <EmptyState
          title={announcements.length ? 'No matching announcements' : 'No published announcements'}
          description={announcements.length
            ? 'Try another search.'
            : 'The API returned no published announcements for this organization.'}
        />
      ) : (
        <div className="engagement-announcement-list">
          {filtered.map((announcement) => (
            <AnnouncementCard announcement={announcement} key={announcement.announcement_id} />
          ))}
        </div>
      )}
      <p className="gatherly-muted">
        Announcements are read-only here: the backend exposes no create, edit, publish, archive, or branch-targeting endpoint.
      </p>
    </section>
  )
}

function AnnouncementCard({ announcement }: { announcement: Announcement }) {
  return (
    <article className="card card--padded engagement-announcement">
      <div className="engagement-card-title">
        <h3>{announcement.title}</h3>
        <Badge tone="brand">{titleCase(announcement.status)}</Badge>
      </div>
      <p className="engagement-announcement-content">{announcement.content}</p>
      <footer>
        <span>Audience: {announcement.target_audience ?? 'Not specified by API'}</span>
        <time dateTime={announcement.created_at ?? undefined}>{formatDate(announcement.created_at)}</time>
      </footer>
    </article>
  )
}

function NotificationsPanel() {
  const queryClient = useQueryClient()
  const notificationsQuery = useNotifications()
  const notifications = notificationsQuery.data ?? []
  const unreadCount = notifications.filter((notification) => !notification.is_read).length
  const markOne = useMutation({
    mutationFn: markNotificationRead,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: notificationsQueryKey })
    },
  })
  const markAll = useMutation({
    mutationFn: markAllNotificationsRead,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: notificationsQueryKey })
    },
  })

  return (
    <section className="engagement-panel" aria-label="Notifications">
      <div className="engagement-panel-heading">
        <div>
          <h2>Notifications</h2>
          <p>{unreadCount} unread of {notifications.length} returned notifications.</p>
        </div>
        <Button
          disabled={!unreadCount || markAll.isPending}
          onClick={() => markAll.mutate()}
          type="button"
          variant="secondary"
        >
          {markAll.isPending ? 'Updating…' : 'Mark all as read'}
        </Button>
      </div>
      {notificationsQuery.error ? (
        <ErrorState
          title="Unable to load notifications"
          message={errorText(notificationsQuery.error)}
          action={<Button onClick={() => void notificationsQuery.refetch()} type="button" variant="secondary">Retry notifications</Button>}
        />
      ) : notificationsQuery.isLoading ? (
        <LoadingIndicator label="Loading notifications" />
      ) : notifications.length === 0 ? (
        <EmptyState title="No notifications" description="The API returned no notifications for your account." />
      ) : (
        <div className="engagement-notification-list">
          {notifications.map((notification) => (
            <NotificationCard
              disabled={markOne.isPending}
              key={notification.notification_id}
              notification={notification}
              onMarkRead={() => markOne.mutate(notification.notification_id)}
            />
          ))}
        </div>
      )}
      {markOne.error || markAll.error ? (
        <div className="gatherly-error" role="alert">{errorText(markOne.error ?? markAll.error)}</div>
      ) : null}
      <p className="gatherly-muted">Unread count is calculated from the complete unpaginated list returned for your authenticated account. Notification navigation targets are not provided by the API.</p>
    </section>
  )
}

function NotificationCard({
  disabled,
  notification,
  onMarkRead,
}: {
  disabled: boolean
  notification: NotificationRecord
  onMarkRead: () => void
}) {
  return (
    <article className={`card card--padded engagement-notification${notification.is_read ? '' : ' engagement-notification--unread'}`}>
      <div className="engagement-card-title">
        <h3>{notification.title}</h3>
        <Badge tone={notification.is_read ? 'neutral' : 'warning'}>{notification.is_read ? 'Read' : 'Unread'}</Badge>
      </div>
      <p>{notification.message}</p>
      <footer>
        <span>{titleCase(notification.type)}</span>
        <time dateTime={notification.created_at ?? undefined}>{formatDate(notification.created_at)}</time>
        {!notification.is_read ? (
          <Button disabled={disabled} onClick={onMarkRead} type="button" variant="secondary">Mark as read</Button>
        ) : null}
      </footer>
    </article>
  )
}

function FollowUpsPanel({ role }: { role: string }) {
  const queryClient = useQueryClient()
  const canView = followUpViewRoles.includes(role)
  const canCreate = followUpCreateRoles.includes(role)
  const canUpdate = followUpUpdateRoles.includes(role)
  const canArchive = followUpArchiveRoles.includes(role)
  const requiresBranch = !organizationWideRoles.includes(role)
  const [branchId, setBranchId] = useState('')
  const [status, setStatus] = useState<FollowUpStatus | 'all'>('all')
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [selectedId, setSelectedId] = useState('')
  const [editorOpen, setEditorOpen] = useState(false)
  const [editingDetails, setEditingDetails] = useState<FollowUpCampaignDetails | null>(null)
  const [archiveTarget, setArchiveTarget] = useState<FollowUpCampaign | null>(null)
  const [activationTarget, setActivationTarget] = useState<FollowUpCampaign | null>(null)
  const [activationAcknowledged, setActivationAcknowledged] = useState(false)
  const [formError, setFormError] = useState('')
  const [actionError, setActionError] = useState('')
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [channel, setChannel] = useState<FollowUpChannel>('email')
  const [trigger, setTrigger] = useState<FollowUpTrigger>('manual')
  const [inactiveDays, setInactiveDays] = useState('14')
  const [birthdayDays, setBirthdayDays] = useState('0')
  const [eventId, setEventId] = useState('')
  const [scheduledAt, setScheduledAt] = useState('')
  const [messageSearch, setMessageSearch] = useState('')
  const [memberPage, setMemberPage] = useState(1)
  const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>([])
  const [steps, setSteps] = useState<Array<{
    message_template: string
    delay_amount: string
    delay_unit: 'minutes' | 'hours' | 'days' | 'weeks'
    is_active: boolean
  }>>([{ message_template: '', delay_amount: '0', delay_unit: 'minutes', is_active: true }])

  const branchesQuery = useQuery({
    queryKey: [...membersQueryKey, 'branches'],
    queryFn: getMemberBranches,
    enabled: canView,
  })
  const campaignsQuery = useFollowUpCampaigns(
    { page, status, branchId },
    canView && (!requiresBranch || Boolean(branchId)),
  )
  const selectedCampaign = campaignsQuery.data?.campaigns.find((campaign) => campaign.campaign_id === selectedId) ?? null
  const hideOrgWideDetails = role === 'department_leader' && selectedCampaign?.branch_id === null
  const detailsQuery = useQuery({
    queryKey: [...followUpsQueryKey, 'detail', selectedId, branchId],
    queryFn: () => getFollowUpCampaign(selectedId, branchId),
    enabled: canView && Boolean(selectedId) && Boolean(selectedCampaign) && !hideOrgWideDetails,
    staleTime: 30_000,
  })
  const memberQuery = useQuery({
    queryKey: [...membersQueryKey, 'follow-up-audience', { branchId, page: memberPage, messageSearch }],
    queryFn: () => getMembers({
      page: memberPage,
      limit: 50,
      search: messageSearch,
      status: 'active',
      branchId,
    }),
    enabled: editorOpen && canCreate && !editingDetails && (!requiresBranch || Boolean(branchId)),
  })
  const campaignMutation = useMutation({
    mutationFn: async (command:
      | { type: 'create'; input: FollowUpCampaignInput }
      | { type: 'update'; campaignId: string; input: FollowUpCampaignUpdate }) => {
      if (command.type === 'create') return createFollowUpCampaign(command.input, branchId)
      await updateFollowUpCampaign(command.campaignId, command.input, branchId)
      return null
    },
    onSuccess: async (result) => {
      await queryClient.invalidateQueries({ queryKey: followUpsQueryKey })
      if (result?.campaign_id) setSelectedId(result.campaign_id)
      setEditorOpen(false)
      setEditingDetails(null)
    },
    onError: (error) => setFormError(errorText(error)),
  })
  const actionMutation = useMutation({
    mutationFn: (command: { campaignId: string; action: 'activate' | 'pause' | 'archive' }) =>
      transitionFollowUpCampaign(command.campaignId, command.action, branchId),
    onSuccess: async () => {
      setArchiveTarget(null)
      setActivationTarget(null)
      setActivationAcknowledged(false)
      setActionError('')
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: followUpsQueryKey }),
        queryClient.invalidateQueries({ queryKey: [...followUpsQueryKey, 'detail'] }),
      ])
    },
    onError: (error) => setActionError(errorText(error)),
  })
  const branchScopedCampaigns = requiresBranch && role === 'department_leader'
    ? (campaignsQuery.data?.campaigns ?? []).filter((campaign) => campaign.branch_id === branchId)
    : campaignsQuery.data?.campaigns ?? []
  const campaigns = branchScopedCampaigns.filter((campaign) =>
    `${campaign.name} ${campaign.description ?? ''}`.toLowerCase().includes(search.trim().toLowerCase()),
  )
  const pagination = campaignsQuery.data?.pagination
  const members = memberQuery.data?.members ?? []
  const memberPages = memberQuery.data?.pagination.pages ?? 1

  function resetEditor() {
    setFormError('')
    setEditingDetails(null)
    setName('')
    setDescription('')
    setChannel('email')
    setTrigger('manual')
    setInactiveDays('14')
    setBirthdayDays('0')
    setEventId('')
    setScheduledAt('')
    setMessageSearch('')
    setMemberPage(1)
    setSelectedMemberIds([])
    setSteps([{ message_template: '', delay_amount: '0', delay_unit: 'minutes', is_active: true }])
    setEditorOpen(true)
  }

  function openEdit(details: FollowUpCampaignDetails) {
    setFormError('')
    setEditingDetails(details)
    setName(details.campaign.name)
    setDescription(details.campaign.description ?? '')
    setChannel(details.campaign.channel)
    setSteps(details.steps.map((step) => ({
      message_template: step.message_template,
      delay_amount: String(step.delay_amount),
      delay_unit: ['minutes', 'hours', 'days', 'weeks'].includes(step.delay_unit)
        ? step.delay_unit as 'minutes' | 'hours' | 'days' | 'weeks'
        : 'minutes',
      is_active: step.is_active,
    })))
    setEditorOpen(true)
  }

  function toggleMember(memberId: string, checked: boolean) {
    setSelectedMemberIds((current) => checked
      ? current.includes(memberId) ? current : [...current, memberId]
      : current.filter((id) => id !== memberId))
  }

  function submitCampaign(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError('')
    if (!name.trim() || name.trim().length > 255) {
      setFormError('Campaign name is required and must be 255 characters or fewer.')
      return
    }
    if (!editingDetails && selectedMemberIds.length === 0) {
      setFormError('Select at least one active member for this campaign audience.')
      return
    }
    if (steps.length === 0 || steps.some((step) =>
      !step.message_template.trim() ||
      step.message_template.length > 1600 ||
      !Number.isInteger(Number(step.delay_amount)) ||
      Number(step.delay_amount) < 0,
    )) {
      setFormError('Add at least one step. Each template must be 1–1,600 characters and delays must be non-negative whole numbers.')
      return
    }
    let normalizedScheduledAt: string | null = null
    if (trigger === 'scheduled') {
      const date = scheduledAt ? new Date(scheduledAt) : null
      if (!date || Number.isNaN(date.getTime())) {
        setFormError('Choose a valid date and time for this scheduled draft.')
        return
      }
      normalizedScheduledAt = date.toISOString().slice(0, 19).replace('T', ' ')
    }
    if (trigger === 'inactive_member' && (!Number.isInteger(Number(inactiveDays)) || Number(inactiveDays) < 1 || Number(inactiveDays) > 365)) {
      setFormError('Inactive-member delay must be between 1 and 365 days.')
      return
    }
    if (trigger === 'birthday' && (!Number.isInteger(Number(birthdayDays)) || Number(birthdayDays) < 0 || Number(birthdayDays) > 30)) {
      setFormError('Birthday offset must be between 0 and 30 days.')
      return
    }
    if (trigger === 'event_attended' && !eventId.trim()) {
      setFormError('Enter the event ID required by the event-attended trigger.')
      return
    }

    const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
    const triggerConfig: Record<string, unknown> = {}
    if (trigger === 'inactive_member') triggerConfig.days_inactive = Number(inactiveDays)
    if (trigger === 'birthday') triggerConfig.days_before = Number(birthdayDays)
    if (trigger === 'event_attended') triggerConfig.event_id = eventId.trim()
    if (trigger === 'scheduled') {
      triggerConfig.run_at = normalizedScheduledAt
      triggerConfig.timezone = timezone
    }
    const stepInput = steps.map((step, index) => ({
      step_order: index + 1,
      delay_amount: Number(step.delay_amount),
      delay_unit: step.delay_unit,
      message_template: step.message_template.trim(),
      is_active: step.is_active,
    }))

    if (editingDetails) {
      campaignMutation.mutate({
        type: 'update',
        campaignId: editingDetails.campaign.campaign_id,
        input: { name: name.trim(), description: description.trim(), channel, steps: stepInput },
      })
      return
    }

    campaignMutation.mutate({
      type: 'create',
      input: {
        name: name.trim(),
        description: description.trim(),
        audience_type: 'selected',
        schedule_type: trigger === 'scheduled' ? 'scheduled' : 'immediate',
        scheduled_at: normalizedScheduledAt,
        timezone,
        status: 'draft',
        channel,
        trigger_type: trigger,
        trigger_config: triggerConfig,
        audience: { selected_member_ids: selectedMemberIds },
        steps: stepInput,
      },
    })
  }

  if (!canView) {
    return (
      <section className="engagement-panel">
        <ErrorState title="Follow-up access restricted" message="Your organization role is not permitted to view follow-up campaign records." />
      </section>
    )
  }

  return (
    <section className="engagement-panel" aria-label="Follow-up campaigns">
      <div className="engagement-panel-heading">
        <div>
          <h2>Follow-up campaigns</h2>
          <p>Manage automated follow-up workflows and review server-reported activity.</p>
        </div>
        {canCreate ? <Button disabled={requiresBranch && !branchId} onClick={resetEditor} type="button">Create draft campaign</Button> : null}
      </div>
      <div className="engagement-follow-up-filters">
        <Select id="follow-up-branch" label="Branch context" onChange={(event) => {
          setBranchId(event.target.value)
          setPage(1)
          setSelectedId('')
        }} value={branchId}>
          {!requiresBranch ? <option value="">All accessible branches</option> : <option value="">Choose a branch</option>}
          {(branchesQuery.data ?? []).map((branch) => (
            <option key={branch.branch_id} value={branch.branch_id}>{branch.name}</option>
          ))}
        </Select>
        <Select id="follow-up-status" label="Campaign status" onChange={(event) => {
          setStatus(event.target.value as FollowUpStatus | 'all')
          setPage(1)
        }} value={status}>
          <option value="all">All statuses</option>
          {campaignStatuses.map((value) => <option key={value} value={value}>{titleCase(value)}</option>)}
        </Select>
        <Input id="follow-up-search" label="Search current page" onChange={(event) => setSearch(event.target.value)} value={search} />
      </div>
      {requiresBranch && !branchId ? (
        <p className="gatherly-muted">Choose an authorized branch to view branch-scoped follow-up campaigns.</p>
      ) : branchesQuery.error ? (
        <ErrorState title="Unable to load branches" message={errorText(branchesQuery.error)} />
      ) : campaignsQuery.error ? (
        <ErrorState title="Unable to load follow-up campaigns" message={errorText(campaignsQuery.error)} action={
          <Button onClick={() => void campaignsQuery.refetch()} type="button" variant="secondary">Retry campaigns</Button>
        } />
      ) : campaignsQuery.isLoading ? (
        <LoadingIndicator label="Loading follow-up campaigns" />
      ) : campaigns.length === 0 ? (
        <EmptyState title="No follow-up campaigns" description="The API returned no campaigns matching this branch and status." />
      ) : (
        <>
          <div className="engagement-campaign-list">
            {campaigns.map((campaign) => (
              <CampaignCard
                canArchive={canArchive}
                canUpdate={canUpdate}
                campaign={campaign}
                isSelected={campaign.campaign_id === selectedId}
                key={campaign.campaign_id}
                onActivate={() => {
                  setActivationTarget(campaign)
                  setActivationAcknowledged(false)
                  setActionError('')
                }}
                onArchive={() => setArchiveTarget(campaign)}
                onPause={() => actionMutation.mutate({ campaignId: campaign.campaign_id, action: 'pause' })}
                onSelect={() => setSelectedId(campaign.campaign_id)}
                pending={actionMutation.isPending}
              />
            ))}
          </div>
          {pagination ? (
            <div className="communication-pagination">
              <Button disabled={page <= 1} onClick={() => setPage(page - 1)} type="button" variant="secondary">Previous</Button>
              <span>Page {pagination.page} of {pagination.pages} · {pagination.total} total</span>
              <Button disabled={page >= pagination.pages} onClick={() => setPage(page + 1)} type="button" variant="secondary">Next</Button>
            </div>
          ) : null}
        </>
      )}
      {actionError ? <div className="gatherly-error" role="alert">{actionError}</div> : null}

      {selectedCampaign ? (
        <section className="card card--padded engagement-campaign-details" aria-label="Selected campaign details">
          <div className="engagement-panel-heading">
            <div>
              <h3>{selectedCampaign.name}</h3>
              <p>{selectedCampaign.description || 'No description'}</p>
            </div>
            {canUpdate && detailsQuery.data ? (
              <Button onClick={() => openEdit(detailsQuery.data!)} type="button" variant="secondary">Edit campaign</Button>
            ) : null}
          </div>
          {hideOrgWideDetails ? (
            <p className="gatherly-muted">Detailed executions for organization-wide campaigns are hidden in branch scope.</p>
          ) : detailsQuery.error ? (
            <ErrorState title="Unable to load campaign details" message={errorText(detailsQuery.error)} action={
              <Button onClick={() => void detailsQuery.refetch()} type="button" variant="secondary">Retry details</Button>
            } />
          ) : detailsQuery.isLoading ? (
            <LoadingIndicator label="Loading campaign details" />
          ) : detailsQuery.data ? (
            <CampaignDetailsPanel details={detailsQuery.data} />
          ) : null}
          <p className="gatherly-muted">
            New campaigns are saved as drafts with their delivery channel persisted. Activation requires explicit confirmation; SMS delivery requires an enabled gateway and only members with recorded opt-in consent are eligible.
          </p>
        </section>
      ) : null}

      <Modal onClose={() => {
        if (!campaignMutation.isPending) {
          setEditorOpen(false)
          setEditingDetails(null)
          setFormError('')
        }
      }} open={editorOpen} title={editingDetails ? 'Edit follow-up campaign' : 'Create draft follow-up campaign'}>
        <form className="engagement-campaign-form" onSubmit={submitCampaign}>
          {formError ? <div className="gatherly-error" role="alert">{formError}</div> : null}
          <Input
            id="follow-up-name"
            label="Campaign name"
            maxLength={255}
            onChange={(event) => setName(event.target.value)}
            required
            value={name}
          />
          <Select
            id="follow-up-channel"
            label="Delivery channel"
            onChange={(event) => setChannel(event.target.value as FollowUpChannel)}
            value={channel}
          >
            <option value="email">Email</option>
            <option value="sms">SMS (requires explicit member opt-in)</option>
          </Select>
          <label className="form-control" htmlFor="follow-up-description">
            <span>Description</span>
            <textarea id="follow-up-description" className="form-control__input" onChange={(event) => setDescription(event.target.value)} value={description} />
          </label>
          {!editingDetails ? (
            <>
              <Select id="follow-up-trigger" label="Trigger" onChange={(event) => setTrigger(event.target.value as FollowUpTrigger)} value={trigger}>
                {campaignTriggers.map((value) => <option key={value} value={value}>{titleCase(value)}</option>)}
              </Select>
              {trigger === 'inactive_member' ? (
                <Input id="follow-up-inactive-days" label="Days inactive (1–365)" max={365} min={1} onChange={(event) => setInactiveDays(event.target.value)} type="number" value={inactiveDays} />
              ) : null}
              {trigger === 'birthday' ? (
                <Input id="follow-up-birthday-days" label="Days before birthday (0–30)" max={30} min={0} onChange={(event) => setBirthdayDays(event.target.value)} type="number" value={birthdayDays} />
              ) : null}
              {trigger === 'event_attended' ? (
                <Input id="follow-up-event-id" label="Event ID" onChange={(event) => setEventId(event.target.value)} value={eventId} />
              ) : null}
              {trigger === 'scheduled' ? (
                <Input id="follow-up-scheduled-at" label="Scheduled time" onChange={(event) => setScheduledAt(event.target.value)} type="datetime-local" value={scheduledAt} />
              ) : null}
              <label className="form-control" htmlFor="follow-up-member-search">
                <span>Search active members</span>
                <input id="follow-up-member-search" className="form-control__input" onChange={(event) => {
                  setMessageSearch(event.target.value)
                  setMemberPage(1)
                }} value={messageSearch} />
              </label>
              {memberQuery.error ? <ErrorState title="Unable to load members" message={errorText(memberQuery.error)} /> : memberQuery.isLoading ? (
                <LoadingIndicator label="Loading active members" />
              ) : members.length ? (
                <div className="communication-member-list">
                  {members.map((member) => (
                    <label className="communication-member-option" key={member.member_id}>
                      <input checked={selectedMemberIds.includes(member.member_id)} onChange={(event) => toggleMember(member.member_id, event.target.checked)} type="checkbox" />
                      <span><strong>{`${member.first_name} ${member.last_name}`.trim()}</strong><small>{member.email ?? member.phone ?? member.member_id}</small></span>
                    </label>
                  ))}
                </div>
              ) : <p className="gatherly-muted">No active members match this search and branch.</p>}
              {memberPages > 1 ? (
                <div className="communication-pagination">
                  <Button disabled={memberPage <= 1} onClick={() => setMemberPage(memberPage - 1)} type="button" variant="secondary">Previous members</Button>
                  <span>Page {memberPage} of {memberPages}</span>
                  <Button disabled={memberPage >= memberPages} onClick={() => setMemberPage(memberPage + 1)} type="button" variant="secondary">Next members</Button>
                </div>
              ) : null}
            </>
          ) : (
            <p className="gatherly-muted">Audience and trigger are not editable through the inspected update endpoint.</p>
          )}
          <div className="engagement-step-editor">
            <div className="engagement-panel-heading">
              <h3>Message steps</h3>
              {!editingDetails ? <Button onClick={() => setSteps((current) => [...current, { message_template: '', delay_amount: '0', delay_unit: 'minutes', is_active: true }])} type="button" variant="secondary">Add step</Button> : null}
            </div>
            {steps.map((step, index) => (
              <fieldset className="engagement-step" key={index}>
                <legend>Step {index + 1}</legend>
                <label className="form-control" htmlFor={`follow-up-step-${index}`}>
                  <span>Message template ({step.message_template.length}/1600)</span>
                  <textarea
                    className="form-control__input communication-message-input"
                    id={`follow-up-step-${index}`}
                    maxLength={1600}
                    onChange={(event) => setSteps((current) => current.map((item, stepIndex) =>
                      stepIndex === index ? { ...item, message_template: event.target.value } : item))}
                    required
                    value={step.message_template}
                  />
                </label>
                <div className="engagement-step-delay">
                  <Input id={`follow-up-delay-${index}`} label="Delay amount" min={0} onChange={(event) => setSteps((current) => current.map((item, stepIndex) =>
                    stepIndex === index ? { ...item, delay_amount: event.target.value } : item))} type="number" value={step.delay_amount} />
                  <Select id={`follow-up-unit-${index}`} label="Delay unit" onChange={(event) => setSteps((current) => current.map((item, stepIndex) =>
                    stepIndex === index ? { ...item, delay_unit: event.target.value as typeof item.delay_unit } : item))} value={step.delay_unit}>
                    <option value="minutes">Minutes</option><option value="hours">Hours</option><option value="days">Days</option><option value="weeks">Weeks</option>
                  </Select>
                  {steps.length > 1 ? <Button onClick={() => setSteps((current) => current.filter((_, stepIndex) => stepIndex !== index))} type="button" variant="secondary">Remove step</Button> : null}
                </div>
              </fieldset>
            ))}
          </div>
          <div className="gatherly-form__actions">
            <Button disabled={campaignMutation.isPending} onClick={() => {
              setEditorOpen(false)
              setEditingDetails(null)
              setFormError('')
            }} type="button" variant="secondary">Cancel</Button>
            <Button disabled={campaignMutation.isPending || (requiresBranch && !branchId)} type="submit">
              {campaignMutation.isPending ? 'Saving…' : editingDetails ? 'Save changes' : 'Save draft'}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal onClose={() => {
        if (!actionMutation.isPending) {
          setActivationTarget(null)
          setActivationAcknowledged(false)
        }
      }} open={Boolean(activationTarget)} title="Activate follow-up campaign?">
        <p>Activating “{activationTarget?.name}” starts its saved automation. Messages may be sent when its configured trigger and schedule run.</p>
        {activationTarget?.channel === 'sms' ? (
          <p className="gatherly-muted">Only members with explicit SMS opt-in are eligible. Members without recorded opt-in will be skipped, and an enabled SMS gateway is required.</p>
        ) : (
          <p className="gatherly-muted">The campaign will use its saved email channel and selected audience. Verify the message content and recipients before continuing.</p>
        )}
        <label className="engagement-activation-acknowledgement">
          <input checked={activationAcknowledged} onChange={(event) => setActivationAcknowledged(event.target.checked)} type="checkbox" />
          I reviewed the channel, audience, trigger and message steps, and authorize this campaign to run.
        </label>
        {actionMutation.error ? <div className="gatherly-error" role="alert">{errorText(actionMutation.error)}</div> : null}
        <div className="gatherly-form__actions">
          <Button disabled={actionMutation.isPending} onClick={() => setActivationTarget(null)} type="button" variant="secondary">Cancel</Button>
          <Button disabled={!activationAcknowledged || actionMutation.isPending} onClick={() => {
            if (activationTarget && activationAcknowledged) {
              actionMutation.mutate({ campaignId: activationTarget.campaign_id, action: 'activate' })
            }
          }} type="button">{actionMutation.isPending ? 'Activating…' : 'Confirm activation'}</Button>
        </div>
      </Modal>

      <Modal onClose={() => {
        if (!actionMutation.isPending) setArchiveTarget(null)
      }} open={Boolean(archiveTarget)} title="Archive follow-up campaign?">
        <p>Archive “{archiveTarget?.name}”? Archived automation will not continue through the follow-up runner.</p>
        {actionMutation.error ? <div className="gatherly-error" role="alert">{errorText(actionMutation.error)}</div> : null}
        <div className="gatherly-form__actions">
          <Button disabled={actionMutation.isPending} onClick={() => setArchiveTarget(null)} type="button" variant="secondary">Cancel</Button>
          <Button disabled={actionMutation.isPending} onClick={() => {
            if (archiveTarget) actionMutation.mutate({ campaignId: archiveTarget.campaign_id, action: 'archive' })
          }} type="button" variant="danger">{actionMutation.isPending ? 'Archiving…' : 'Confirm archive'}</Button>
        </div>
      </Modal>
    </section>
  )
}

function CampaignCard({
  canArchive,
  canUpdate,
  campaign,
  isSelected,
  onActivate,
  onArchive,
  onPause,
  onSelect,
  pending,
}: {
  canArchive: boolean
  canUpdate: boolean
  campaign: FollowUpCampaign
  isSelected: boolean
  onActivate: () => void
  onArchive: () => void
  onPause: () => void
  onSelect: () => void
  pending: boolean
}) {
  return (
    <article className={`card card--padded engagement-campaign-card${isSelected ? ' engagement-campaign-card--selected' : ''}`}>
      <div className="engagement-card-title">
        <h3>{campaign.name}</h3>
        <Badge tone={campaign.status === 'active' ? 'brand' : campaign.status === 'paused' ? 'warning' : 'neutral'}>{titleCase(campaign.status)}</Badge>
      </div>
      <p>{campaign.description || 'No description'}</p>
      <dl className="engagement-campaign-metrics">
        <div><dt>Trigger</dt><dd>{titleCase(campaign.trigger_type)}</dd></div>
        <div><dt>Steps</dt><dd>{campaign.steps_count}</dd></div>
        <div><dt>Executions</dt><dd>{campaign.executions_count}</dd></div>
        <div><dt>Delivery rate</dt><dd>{campaign.delivery_rate}%</dd></div>
        <div><dt>Last activity</dt><dd>{formatDate(campaign.last_activity_at)}</dd></div>
      </dl>
      <div className="engagement-card-actions">
        <Button onClick={onSelect} type="button" variant="secondary">View details</Button>
        {canUpdate && (campaign.status === 'draft' || campaign.status === 'paused') ? <Button disabled={pending} onClick={onActivate} type="button">{campaign.status === 'paused' ? 'Resume' : 'Activate'}</Button> : null}
        {canUpdate && campaign.status === 'active' ? <Button disabled={pending} onClick={onPause} type="button" variant="secondary">Pause</Button> : null}
        {canArchive && campaign.status !== 'archived' ? <Button disabled={pending} onClick={onArchive} type="button" variant="danger">Archive</Button> : null}
      </div>
    </article>
  )
}

function CampaignDetailsPanel({ details }: { details: FollowUpCampaignDetails }) {
  const { analytics } = details
  return (
    <div className="engagement-campaign-detail-content">
      <dl className="engagement-campaign-metrics">
        <div><dt>Scheduled</dt><dd>{analytics.scheduled}</dd></div>
        <div><dt>Processing</dt><dd>{analytics.processing}</dd></div>
        <div><dt>Sent</dt><dd>{analytics.sent}</dd></div>
        <div><dt>Delivered</dt><dd>{analytics.delivered}</dd></div>
        <div><dt>Failed</dt><dd>{analytics.failed}</dd></div>
        <div><dt>Delivery rate</dt><dd>{analytics.delivery_rate}%</dd></div>
      </dl>
      <h4>Steps</h4>
      <ol className="engagement-step-list">
        {details.steps.map((step) => (
          <li key={step.step_id || step.step_order}>
            <strong>Step {step.step_order}</strong>
            <span>{step.delay_amount} {step.delay_unit} · {step.is_active ? 'Active' : 'Inactive'}</span>
            <p>{step.message_template}</p>
          </li>
        ))}
      </ol>
      <h4>Recent executions</h4>
      {details.executions.length ? (
        <Table>
          <TableHead><TableRow><TableHeader>Member</TableHeader><TableHeader>Status</TableHeader><TableHeader>Created</TableHeader><TableHeader>Failure</TableHeader></TableRow></TableHead>
          <TableBody>
            {details.executions.map((execution) => (
              <TableRow key={execution.execution_id}>
                <TableCell>{execution.member_name}</TableCell>
                <TableCell>{execution.status}</TableCell>
                <TableCell>{formatDate(execution.created_at)}</TableCell>
                <TableCell>{execution.failure_reason ?? '—'}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      ) : <EmptyState title="No campaign executions" description="The backend returned no execution records." />}
    </div>
  )
}

export function EngagementPage() {
  const { user } = useTenantAuth()
  const role = typeof user?.role === 'string' ? user.role : ''
  const [searchParams, setSearchParams] = useSearchParams()
  const requestedTab = searchParams.get('tab')
  const tab = requestedTab === 'announcements' || requestedTab === 'follow-ups'
    ? requestedTab
    : 'notifications'
  const announcementsQuery = useAnnouncements()
  const notificationsQuery = useNotifications()
  const unreadCount = (notificationsQuery.data ?? []).filter((notification) => !notification.is_read).length

  function selectTab(nextTab: 'announcements' | 'notifications' | 'follow-ups') {
    setSearchParams({ tab: nextTab }, { replace: true })
  }

  return (
    <div className="engagement-page">
      <PageHeader title="Engagement" description="Announcements, account notifications, and member follow-up automation." />
      <nav className="engagement-tabs" aria-label="Engagement sections">
        <button aria-current={tab === 'notifications' ? 'page' : undefined} onClick={() => selectTab('notifications')} type="button">
          Notifications{notificationsQuery.data ? ` (${unreadCount} unread)` : ''}
        </button>
        <button aria-current={tab === 'announcements' ? 'page' : undefined} onClick={() => selectTab('announcements')} type="button">
          Announcements{announcementsQuery.data ? ` (${announcementsQuery.data.length})` : ''}
        </button>
        {followUpViewRoles.includes(role) ? (
          <button aria-current={tab === 'follow-ups' ? 'page' : undefined} onClick={() => selectTab('follow-ups')} type="button">Follow-up campaigns</button>
        ) : null}
      </nav>
      {tab === 'announcements' ? <AnnouncementPanel /> : null}
      {tab === 'notifications' ? <NotificationsPanel /> : null}
      {tab === 'follow-ups' && followUpViewRoles.includes(role) ? <FollowUpsPanel role={role} /> : null}
      {tab === 'follow-ups' && !followUpViewRoles.includes(role) ? (
        <section className="engagement-panel">
          <ErrorState title="Follow-up access restricted" message="Your organization role is not permitted to view follow-up campaign records." />
        </section>
      ) : null}
    </div>
  )
}
