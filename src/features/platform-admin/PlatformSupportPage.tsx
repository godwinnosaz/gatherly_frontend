import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { LifeBuoy, RefreshCw } from 'lucide-react'
import { Badge } from '../../shared/components/Badge'
import { Button } from '../../shared/components/Button'
import { EmptyState, ErrorState, LoadingIndicator } from '../../shared/components/Feedback'
import { Input, Select } from '../../shared/components/FormControls'
import { PageHeader } from '../../shared/components/PageHeader'
import { getPlatformAdmins, getPlatformSupportTicket, getPlatformSupportTickets, hasPlatformPermission, updatePlatformSupportTicket, type PlatformTicketPriority, type PlatformTicketStatus } from './platform-admin-api'
import { usePlatformProfile } from './use-platform-profile'

const statuses: PlatformTicketStatus[] = ['open', 'in_progress', 'waiting_customer', 'resolved', 'closed']
const priorities: PlatformTicketPriority[] = ['low', 'normal', 'high', 'urgent']
const statusTone = (status: string): 'brand' | 'danger' | 'warning' | 'neutral' => status === 'resolved' || status === 'closed' ? 'brand' : status === 'open' ? 'warning' : 'neutral'
const priorityTone = (priority: string): 'brand' | 'danger' | 'warning' | 'neutral' => priority === 'urgent' ? 'danger' : priority === 'high' ? 'warning' : 'neutral'

export function PlatformSupportPage() {
  const profile = usePlatformProfile()
  const queryClient = useQueryClient()
  const [statusFilter, setStatusFilter] = useState('')
  const [selectedId, setSelectedId] = useState('')
  const [nextStatus, setNextStatus] = useState<PlatformTicketStatus>('open')
  const [nextPriority, setNextPriority] = useState<PlatformTicketPriority>('normal')
  const [assignee, setAssignee] = useState('')
  const [message, setMessage] = useState('')
  const [internal, setInternal] = useState(true)
  const canRead = profile.data ? hasPlatformPermission(profile.data, 'platform.support.read') : false
  const canManage = profile.data ? hasPlatformPermission(profile.data, 'platform.support.manage') : false

  const listQuery = useQuery({
    queryKey: ['platform-support-tickets', statusFilter],
    queryFn: () => getPlatformSupportTickets({ limit: 50, offset: 0, status: statusFilter }),
    enabled: canRead,
    retry: false,
    refetchOnMount: 'always',
  })
  const detailQuery = useQuery({
    queryKey: ['platform-support-ticket', selectedId],
    queryFn: () => getPlatformSupportTicket(selectedId),
    enabled: canRead && Boolean(selectedId),
    retry: false,
  })
  const adminsQuery = useQuery({
    queryKey: ['platform-support-assignees'],
    queryFn: () => getPlatformAdmins({ limit: 100, offset: 0 }),
    enabled: canManage && Boolean(profile.data && hasPlatformPermission(profile.data, 'platform.admins.read')),
    retry: false,
  })
  const updateMutation = useMutation({
    mutationFn: () => updatePlatformSupportTicket(selectedId, {
      status: nextStatus,
      priority: nextPriority,
      assigned_platform_user_id: assignee,
      ...(message.trim() ? { message: message.trim(), is_internal: internal } : {}),
    }),
    onSuccess: async () => {
      setMessage('')
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['platform-support-tickets'] }),
        queryClient.invalidateQueries({ queryKey: ['platform-support-ticket', selectedId] }),
      ])
    },
  })

  if (profile.isPending || profile.isFetching) return <LoadingIndicator label="Verifying platform access" />
  if (!profile.data || profile.isError) return <ErrorState title="Unable to verify platform access" message="Please sign in again." />
  if (!canRead) return <ErrorState title="Platform permission required" message="This account does not have platform.support.read." />

  return (
    <div className="platform-admin-page">
      <PageHeader title="Customer support" description="Manage church and fellowship support requests, assign platform administrators, respond to customers and keep private internal notes." />
      <section className="card card--padded">
        <div className="platform-section-heading"><div><h2>Support queue</h2><p>Tickets from organisations using Gatherly.</p></div><Button variant="secondary" disabled={listQuery.isFetching} onClick={() => void listQuery.refetch()}><RefreshCw size={15} /> Refresh</Button></div>
        <div className="platform-support-filter"><Select id="support-status-filter" label="Filter by status" value={statusFilter} onChange={(event) => { setStatusFilter(event.target.value); setSelectedId('') }}><option value="">All tickets</option>{statuses.map((status) => <option key={status} value={status}>{status.replace('_', ' ')}</option>)}</Select></div>
        {listQuery.isError ? <ErrorState title="Unable to load support queue" message={listQuery.error instanceof Error ? listQuery.error.message : 'Support tickets are unavailable. Check that migration 033 is applied.'} /> : listQuery.isPending ? <LoadingIndicator label="Loading support queue" /> : listQuery.data?.items.length ? (
          <div className="platform-support-layout">
            <div className="platform-support-list">
              {listQuery.data.items.map((ticket) => <button className={`platform-support-ticket ${selectedId === ticket.ticket_id ? 'is-selected' : ''}`} key={ticket.ticket_id} onClick={() => { setSelectedId(ticket.ticket_id); setNextStatus(ticket.status); setNextPriority(ticket.priority); setAssignee(ticket.assigned_platform_user_id || ''); setMessage(''); updateMutation.reset() }} type="button">
                <span className="platform-support-ticket-top"><strong>{ticket.subject}</strong><Badge tone={priorityTone(ticket.priority)}>{ticket.priority}</Badge></span>
                <span>{ticket.organisation_name || ticket.tenant_id}</span>
                <span className="platform-support-ticket-bottom"><Badge tone={statusTone(ticket.status)}>{ticket.status.replace('_', ' ')}</Badge><small>{ticket.updated_at ? new Date(ticket.updated_at).toLocaleString() : '—'}</small></span>
              </button>)}
            </div>
            <div className="platform-support-detail">
              {!selectedId ? <EmptyState title="Select a ticket" description="Choose a support request to review its conversation and manage it." /> : detailQuery.isPending ? <LoadingIndicator label="Loading ticket conversation" /> : detailQuery.isError || !detailQuery.data ? <ErrorState title="Unable to load ticket" message={detailQuery.error instanceof Error ? detailQuery.error.message : 'Ticket details could not be loaded.'} /> : (
                <>
                  <div className="platform-section-heading"><div><h2>{detailQuery.data.subject}</h2><p>{detailQuery.data.organisation_name || detailQuery.data.tenant_id} • {detailQuery.data.ticket_id}</p></div><Badge tone={statusTone(detailQuery.data.status)}>{detailQuery.data.status.replace('_', ' ')}</Badge></div>
                  <div className="platform-support-contact"><span>{detailQuery.data.contact_email || 'No contact email'}</span><span>{detailQuery.data.contact_phone || 'No contact phone'}</span><span>Category: {detailQuery.data.category}</span></div>
                  <div className="platform-support-messages">
                    {detailQuery.data.messages.map((item) => <article className={`platform-support-message ${item.is_internal ? 'is-internal' : ''}`} key={item.message_id}>
                      <div><strong>{item.author_type === 'tenant' ? 'Church / fellowship' : 'Gatherly team'}</strong>{item.is_internal ? <Badge tone="warning">Internal note</Badge> : null}<time>{new Date(item.created_at).toLocaleString()}</time></div>
                      <p>{item.body}</p>
                    </article>)}
                  </div>
                  {canManage ? <form className="platform-support-editor" onSubmit={(event) => { event.preventDefault(); updateMutation.mutate() }}>
                    <h3>Manage ticket</h3>
                    <div className="settings-form-grid">
                      <Select id="support-ticket-status" label="Status" value={nextStatus} onChange={(event) => setNextStatus(event.target.value as PlatformTicketStatus)}>{statuses.map((status) => <option key={status} value={status}>{status.replace('_', ' ')}</option>)}</Select>
                      <Select id="support-ticket-priority" label="Priority" value={nextPriority} onChange={(event) => setNextPriority(event.target.value as PlatformTicketPriority)}>{priorities.map((priority) => <option key={priority} value={priority}>{priority}</option>)}</Select>
                      {adminsQuery.data ? <Select id="support-ticket-assignee" label="Assigned administrator" value={assignee} onChange={(event) => setAssignee(event.target.value)}><option value="">Unassigned</option>{adminsQuery.data.map((admin) => <option key={admin.platform_user_id} value={admin.platform_user_id}>{admin.first_name} {admin.last_name} ({admin.email})</option>)}</Select> : <Input id="support-ticket-assignee" label="Assigned platform user ID (optional)" value={assignee} onChange={(event) => setAssignee(event.target.value)} />}
                    </div>
                    <label className="platform-support-note-label" htmlFor="support-ticket-message">Reply or internal note</label>
                    <textarea className="form-control__input platform-support-message-input" id="support-ticket-message" value={message} onChange={(event) => setMessage(event.target.value)} placeholder="Write a response or internal note…" rows={4} />
                    <label className="platform-support-checkbox"><input type="checkbox" checked={internal} onChange={(event) => setInternal(event.target.checked)} /> Keep this message internal (not visible to the church)</label>
                    {updateMutation.isError ? <p className="form-control__error" role="alert">{updateMutation.error instanceof Error ? updateMutation.error.message : 'Unable to update ticket.'}</p> : null}
                    {updateMutation.isSuccess ? <p className="form-control__success" role="status">Ticket updated successfully.</p> : null}
                    <div className="settings-actions"><Button disabled={updateMutation.isPending}>{updateMutation.isPending ? 'Saving…' : 'Save ticket changes'}</Button></div>
                  </form> : <p className="settings-note">This account can read support tickets but does not have permission to manage them.</p>}
                </>
              )}
            </div>
          </div>
        ) : <EmptyState title="No support tickets" description="No tickets match this filter. New requests submitted by churches will appear here." />}
      </section>
      <p className="settings-note"><LifeBuoy size={14} /> Internal notes are stored separately from public messages and are only exposed to platform users with support access.</p>
    </div>
  )
}
