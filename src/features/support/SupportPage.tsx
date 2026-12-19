import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { LifeBuoy, Plus, Send } from 'lucide-react'
import { Badge } from '../../shared/components/Badge'
import { Button } from '../../shared/components/Button'
import { EmptyState, ErrorState, LoadingIndicator } from '../../shared/components/Feedback'
import { Input, Select } from '../../shared/components/FormControls'
import { PageHeader } from '../../shared/components/PageHeader'
import { createSupportTicket, getMySupportTicket, getMySupportTickets, replyToSupportTicket } from './support-api'

const statusTone = (status: string): 'brand' | 'danger' | 'warning' | 'neutral' => status === 'resolved' || status === 'closed' ? 'brand' : status === 'open' ? 'warning' : 'neutral'

export function SupportPage() {
  const queryClient = useQueryClient()
  const [selectedId, setSelectedId] = useState('')
  const [subject, setSubject] = useState('')
  const [category, setCategory] = useState('general')
  const [message, setMessage] = useState('')
  const [reply, setReply] = useState('')
  const ticketsQuery = useQuery({ queryKey: ['tenant-support-tickets'], queryFn: getMySupportTickets, retry: false })
  const detailQuery = useQuery({
    queryKey: ['tenant-support-ticket', selectedId],
    queryFn: () => getMySupportTicket(selectedId),
    enabled: Boolean(selectedId),
    retry: false,
  })
  const createMutation = useMutation({
    mutationFn: () => createSupportTicket({ subject: subject.trim(), category, message: message.trim() }),
    onSuccess: async (result) => {
      setSubject('')
      setMessage('')
      setSelectedId(result.ticket_id)
      await queryClient.invalidateQueries({ queryKey: ['tenant-support-tickets'] })
    },
  })
  const replyMutation = useMutation({
    mutationFn: () => replyToSupportTicket(selectedId, reply.trim()),
    onSuccess: async () => {
      setReply('')
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['tenant-support-tickets'] }),
        queryClient.invalidateQueries({ queryKey: ['tenant-support-ticket', selectedId] }),
      ])
    },
  })

  return (
    <div className="platform-admin-page tenant-support-page">
      <PageHeader title="Help & support" description="Contact the Gatherly team, follow your support requests and reply to questions." />
      <div className="tenant-support-layout">
        <section className="card card--padded">
          <div className="platform-section-heading"><h2>Your support requests</h2><LifeBuoy size={20} /></div>
          {ticketsQuery.isError ? <ErrorState title="Unable to load support requests" message={ticketsQuery.error instanceof Error ? ticketsQuery.error.message : 'Please try again.'} /> : ticketsQuery.isPending ? <LoadingIndicator label="Loading your support requests" /> : ticketsQuery.data?.length ? <div className="tenant-support-list">
            {ticketsQuery.data.map((ticket) => <button className={`platform-support-ticket ${selectedId === ticket.ticket_id ? 'is-selected' : ''}`} key={ticket.ticket_id} onClick={() => setSelectedId(ticket.ticket_id)} type="button">
              <strong>{ticket.subject}</strong><span>{ticket.category.replace('_', ' ')}</span><span className="platform-support-ticket-bottom"><Badge tone={statusTone(ticket.status)}>{ticket.status.replace('_', ' ')}</Badge><small>{new Date(ticket.updated_at).toLocaleDateString()}</small></span>
            </button>)}
          </div> : <EmptyState title="No support requests yet" description="Create a request and the Gatherly team will follow up here." />}
        </section>
        <section className="card card--padded tenant-support-detail">
          {selectedId ? detailQuery.isPending ? <LoadingIndicator label="Loading support conversation" /> : detailQuery.isError || !detailQuery.data ? <ErrorState title="Unable to load support request" message={detailQuery.error instanceof Error ? detailQuery.error.message : 'Please try again.'} /> : <>
            <div className="platform-section-heading"><div><h2>{detailQuery.data.subject}</h2><p>{detailQuery.data.ticket_id}</p></div><Badge tone={statusTone(detailQuery.data.status)}>{detailQuery.data.status.replace('_', ' ')}</Badge></div>
            <div className="platform-support-messages">{detailQuery.data.messages.map((item) => <article className="platform-support-message" key={item.message_id}>
              <div><strong>{item.author_type === 'tenant' ? 'Your organisation' : 'Gatherly support team'}</strong><time>{new Date(item.created_at).toLocaleString()}</time></div><p>{item.body}</p>
            </article>)}</div>
            {detailQuery.data.status === 'resolved' || detailQuery.data.status === 'closed' ? <p className="settings-note">This request has been closed. Create a new request if you need further assistance.</p> : <form className="tenant-support-reply" onSubmit={(event) => { event.preventDefault(); replyMutation.mutate() }}>
              <label className="platform-support-note-label" htmlFor="tenant-support-reply">Your reply</label>
              <textarea className="form-control__input platform-support-message-input" id="tenant-support-reply" rows={3} value={reply} onChange={(event) => setReply(event.target.value)} placeholder="Add more information or reply to the support team…" />
              {replyMutation.isError ? <p className="form-control__error" role="alert">{replyMutation.error instanceof Error ? replyMutation.error.message : 'Unable to send reply.'}</p> : null}
              <div className="settings-actions"><Button disabled={reply.trim().length < 2 || replyMutation.isPending}>{replyMutation.isPending ? 'Sending…' : 'Send reply'} <Send size={15} /></Button></div>
            </form>}
          </> : <EmptyState title="Select a support request" description="Choose a request from the list, or create a new one." />}
        </section>
      </div>
      <section className="card card--padded">
        <div className="platform-section-heading"><div><h2>Create a support request</h2><p>Describe the issue so our team can investigate.</p></div><Plus size={20} /></div>
        <form className="tenant-support-create" onSubmit={(event) => { event.preventDefault(); createMutation.mutate() }}>
          <div className="settings-form-grid">
            <Input id="support-subject" label="Subject" minLength={5} maxLength={200} required value={subject} onChange={(event) => setSubject(event.target.value)} placeholder="Briefly describe what you need help with" />
            <Select id="support-category" label="Category" value={category} onChange={(event) => setCategory(event.target.value)}>
              <option value="general">General enquiry</option><option value="billing">Billing and subscription</option><option value="technical">Technical issue</option><option value="account">Account access</option><option value="feature_request">Feature request</option>
            </Select>
          </div>
          <label className="platform-support-note-label" htmlFor="support-description">Describe your issue</label>
          <textarea className="form-control__input platform-support-message-input" id="support-description" rows={4} minLength={20} maxLength={10000} required value={message} onChange={(event) => setMessage(event.target.value)} placeholder="Include what happened, what you expected and any useful details…" />
          {createMutation.isError ? <p className="form-control__error" role="alert">{createMutation.error instanceof Error ? createMutation.error.message : 'Unable to create support request.'}</p> : null}
          {createMutation.isSuccess ? <p className="form-control__success" role="status">Your support request has been created.</p> : null}
          <div className="settings-actions"><Button disabled={subject.trim().length < 5 || message.trim().length < 20 || createMutation.isPending}>{createMutation.isPending ? 'Submitting…' : 'Submit support request'}</Button></div>
        </form>
      </section>
    </div>
  )
}
