import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useRef, useState } from 'react'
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
  type MemberRecord,
} from '../members/members-api'
import {
  communicationUsageQueryKey,
  sendEmail,
  type EmailDispatchResult,
} from './communications-api'
import { useCommunicationChannels, useCommunicationUsage, useSmsHistory } from './use-communications'

const emailRoles = [
  'super_admin',
  'pastor',
  'fellowship_admin',
  'department_leader',
  'fellowship_coordinator',
]
const smsRoles = ['super_admin', 'pastor', 'fellowship_admin', 'department_leader']
const organizationWideRoles = ['platform_admin', 'super_admin', 'pastor']
const memberPageSize = 50

function errorText(error: unknown): string {
  if (error instanceof ApiError) return error.message
  return error instanceof Error ? error.message : 'The request could not be completed.'
}

function formatCost(value: string | number | null | undefined, currency = 'NGN'): string {
  return value === null || value === undefined ? 'Not reported' : `${currency} ${value}`
}

function displayDate(value: string | null): string {
  if (!value) return 'Not reported'
  const parsed = new Date(value.replace(' ', 'T'))
  return Number.isNaN(parsed.getTime()) ? value : parsed.toLocaleString()
}

function MemberPicker({
  branchId,
  checkedIds,
  disabled,
  onChange,
  recipients,
  setPage,
  setSearch,
  page,
  search,
  allowed,
}: {
  branchId: string
  checkedIds: string[]
  disabled: boolean
  onChange: (memberId: string, checked: boolean) => void
  recipients: 'email'
  setPage: (page: number) => void
  setSearch: (search: string) => void
  page: number
  search: string
  allowed: boolean
}) {
  const membersQuery = useQuery({
    queryKey: [...membersQueryKey, 'communications', { branchId, page, search }],
    queryFn: () => getMembers({
      page,
      limit: memberPageSize,
      search,
      status: 'active',
      branchId,
    }),
    enabled: allowed,
    staleTime: 30_000,
  })
  const members = membersQuery.data?.members ?? []
  const pages = membersQuery.data?.pagination.pages ?? 1

  return (
    <section className="communication-member-picker" aria-label="Select active recipients">
      <Input
        id={`${recipients}-recipient-search`}
        label="Search active members"
        onChange={(event) => {
          setSearch(event.target.value)
          setPage(1)
        }}
        placeholder="Search by name or contact"
        value={search}
      />
      {membersQuery.error ? (
        <ErrorState title="Unable to load recipients" message={errorText(membersQuery.error)} />
      ) : membersQuery.isLoading ? (
        <LoadingIndicator label="Loading active members" />
      ) : members.length === 0 ? (
        <EmptyState title="No matching members" description="Try another search or branch." />
      ) : (
        <div className="communication-member-list">
          {members.map((member) => {
            const contact = member.email
            const checked = checkedIds.includes(member.member_id)
            return (
              <label className="communication-member-option" key={member.member_id}>
                <input
                  checked={checked}
                  disabled={disabled || !contact}
                  onChange={(event) => onChange(member.member_id, event.target.checked)}
                  type="checkbox"
                />
                <span>
                  <strong>{`${member.first_name} ${member.last_name}`.trim()}</strong>
                  <small>{contact || 'No email address on file'}</small>
                </span>
              </label>
            )
          })}
        </div>
      )}
      {pages > 1 ? (
        <div className="communication-pagination">
          <Button disabled={page <= 1} onClick={() => setPage(page - 1)} type="button" variant="secondary">
            Previous
          </Button>
          <span>Page {page} of {pages}</span>
          <Button disabled={page >= pages} onClick={() => setPage(page + 1)} type="button" variant="secondary">
            Next
          </Button>
        </div>
      ) : null}
    </section>
  )
}

function normalizeWhatsappNumber(phone: string | null): string | null {
  if (!phone) return null
  const trimmed = phone.trim()
  const digits = trimmed.replace(/\D/g, '')
  const internationalDigits = digits.startsWith('00') ? digits.slice(2) : digits
  if (internationalDigits.length < 8 || internationalDigits.length > 15) return null
  if (trimmed.startsWith('+')) return digits
  if (digits.startsWith('00')) return internationalDigits
  if (digits.startsWith('0')) return `234${digits.slice(1)}`
  if (digits.length === 10) return `234${digits}`
  return digits
}

function WhatsAppHandoff({ branchId }: { branchId: string }) {
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [message, setMessage] = useState('')
  const [selectedMembers, setSelectedMembers] = useState<MemberRecord[]>([])
  const membersQuery = useQuery({
    queryKey: [...membersQueryKey, 'whatsapp-handoff', { branchId, page, search }],
    queryFn: () => getMembers({
      page,
      limit: memberPageSize,
      search,
      status: 'active',
      branchId,
    }),
    staleTime: 30_000,
  })
  const members = membersQuery.data?.members ?? []
  const pages = membersQuery.data?.pagination.pages ?? 1

  function toggleMember(member: MemberRecord, checked: boolean) {
    setSelectedMembers((current) => checked
      ? current.some((item) => item.member_id === member.member_id)
        ? current
        : [...current, member]
      : current.filter((item) => item.member_id !== member.member_id))
  }

  return (
    <article className="card card--padded communication-composer">
      <h2>WhatsApp handoff</h2>
      <p>
        Prepare a message and open each selected member's WhatsApp chat. Gatherly does not send
        the message or record delivery; review and send it yourself in WhatsApp.
      </p>
      <label className="form-control" htmlFor="whatsapp-handoff-message">
        <span>Message draft</span>
        <textarea
          className="form-control__input communication-message-input"
          id="whatsapp-handoff-message"
          maxLength={4096}
          onChange={(event) => setMessage(event.target.value)}
          value={message}
        />
      </label>
      <Input
        id="whatsapp-recipient-search"
        label="Search active members"
        onChange={(event) => {
          setSearch(event.target.value)
          setPage(1)
        }}
        placeholder="Search by name or phone"
        value={search}
      />
      {membersQuery.error ? (
        <ErrorState title="Unable to load WhatsApp recipients" message={errorText(membersQuery.error)} />
      ) : membersQuery.isLoading ? (
        <LoadingIndicator label="Loading WhatsApp recipients" />
      ) : members.length === 0 ? (
        <EmptyState title="No matching members" description="Try another search or branch." />
      ) : (
        <div className="communication-member-list">
          {members.map((member) => {
            const checked = selectedMembers.some((item) => item.member_id === member.member_id)
            return (
              <label className="communication-member-option" key={member.member_id}>
                <input
                  aria-label={`Select ${member.first_name} ${member.last_name} for WhatsApp handoff`.trim()}
                  checked={checked}
                  disabled={!member.phone}
                  onChange={(event) => toggleMember(member, event.target.checked)}
                  type="checkbox"
                />
                <span>
                  <strong>{`${member.first_name} ${member.last_name}`.trim()}</strong>
                  <small>{member.phone || 'No phone number on file'}</small>
                </span>
              </label>
            )
          })}
        </div>
      )}
      {pages > 1 ? (
        <div className="communication-pagination">
          <Button disabled={page <= 1} onClick={() => setPage(page - 1)} type="button" variant="secondary">Previous</Button>
          <span>Page {page} of {pages}</span>
          <Button disabled={page >= pages} onClick={() => setPage(page + 1)} type="button" variant="secondary">Next</Button>
        </div>
      ) : null}
      <div className="communication-form-actions">
        <span>{selectedMembers.length} recipient(s) selected</span>
      </div>
      {selectedMembers.length ? (
        <ul className="communication-whatsapp-handoff-list">
          {selectedMembers.map((member) => {
            const number = normalizeWhatsappNumber(member.phone)
            const href = number && message.trim()
              ? `https://wa.me/${number}?text=${encodeURIComponent(message.trim())}`
              : null
            return (
              <li key={member.member_id}>
                <span>
                  <strong>{`${member.first_name} ${member.last_name}`.trim()}</strong>
                  <small>{member.phone}</small>
                </span>
                {href ? (
                  <a href={href} rel="noopener noreferrer" target="_blank">Open WhatsApp chat</a>
                ) : (
                  <span className="gatherly-muted">
                    {number ? 'Enter a message first' : 'Phone number is not valid for WhatsApp'}
                  </span>
                )}
              </li>
            )
          })}
        </ul>
      ) : null}
    </article>
  )
}

export function CommunicationsPage() {
  const queryClient = useQueryClient()
  const { user } = useTenantAuth()
  const role = typeof user?.role === 'string' ? user.role : ''
  const canSendEmail = emailRoles.includes(role)
  const canSendSms = smsRoles.includes(role)
  const requiresBranch = !organizationWideRoles.includes(role)
  const [branchId, setBranchId] = useState('')
  const [period, setPeriod] = useState(() => new Date().toISOString().slice(0, 7))
  const [emailRecipients, setEmailRecipients] = useState<string[]>([])
  const [emailSearch, setEmailSearch] = useState('')
  const [emailPage, setEmailPage] = useState(1)
  const [subject, setSubject] = useState('')
  const [emailMessage, setEmailMessage] = useState('')
  const [confirmationOpen, setConfirmationOpen] = useState(false)
  const [dispatchError, setDispatchError] = useState('')
  const [isEmailSending, setIsEmailSending] = useState(false)
  const [emailResult, setEmailResult] = useState<EmailDispatchResult | null>(null)
  const emailLock = useRef(false)

  const branchQuery = useQuery({
    queryKey: [...membersQueryKey, 'branches'],
    queryFn: getMemberBranches,
  })
  const hasRecipientContext = !requiresBranch || Boolean(branchId)
  const channelsQuery = useCommunicationChannels()
  const usageQuery = useCommunicationUsage(period, true)
  const historyQuery = useSmsHistory(branchId, canSendSms && hasRecipientContext)
  const channels = channelsQuery.data
  const usage = usageQuery.data
  const branchOptions = branchQuery.data ?? []

  function updateRecipients(memberId: string, checked: boolean) {
    setEmailRecipients((current) => checked
      ? current.includes(memberId) ? current : [...current, memberId]
      : current.filter((id) => id !== memberId))
  }

  const closeConfirmation = useCallback(() => {
    setConfirmationOpen(false)
    setDispatchError('')
  }, [])

  async function sendEmailCampaign() {
    if (emailLock.current || !canSendEmail || !hasRecipientContext || !emailRecipients.length) return
    emailLock.current = true
    setIsEmailSending(true)
    setDispatchError('')
    try {
      const result = await sendEmail({
        subject: subject.trim(),
        message: emailMessage.trim(),
        member_ids: emailRecipients,
      }, branchId)
      setEmailResult(result)
      setConfirmationOpen(false)
      setEmailRecipients([])
      setSubject('')
      setEmailMessage('')
      await queryClient.invalidateQueries({ queryKey: communicationUsageQueryKey })
    } catch (error) {
      setDispatchError(errorText(error))
    } finally {
      emailLock.current = false
      setIsEmailSending(false)
    }
  }

  const confirmDispatch = sendEmailCampaign
  const closeSendDialog = closeConfirmation
  const branchSelect = (
    <Select
      id="communication-branch"
      disabled={isEmailSending}
      label="Branch context"
      onChange={(event) => {
        setBranchId(event.target.value)
        setEmailRecipients([])
        setEmailResult(null)
      }}
      value={branchId}
    >
      {!requiresBranch ? <option value="">All accessible branches</option> : <option value="">Choose a branch</option>}
      {branchOptions.map((branch) => (
        <option key={branch.branch_id} value={branch.branch_id}>{branch.name}</option>
      ))}
    </Select>
  )

  return (
    <div className="communications-page">
      <PageHeader
        title="Communications"
        description="Review channel readiness, usage and delivery history. Email dispatch is permission-gated; SMS dispatch is withheld pending backend consent enforcement."
      />
      <div className="communications-toolbar">
        {branchSelect}
        <Input
          id="communication-usage-period"
          label="Usage period"
          onChange={(event) => setPeriod(event.target.value)}
          type="month"
          value={period}
        />
      </div>

      <section className="communication-channel-grid" aria-label="Communication channel status">
        {channelsQuery.error ? (
          <ErrorState title="Unable to load channels" message={errorText(channelsQuery.error)} />
        ) : channelsQuery.isLoading ? (
          <LoadingIndicator label="Loading communication channels" />
        ) : channels ? (
          <>
            <article className="card card--padded communication-channel-card">
              <div className="communication-card-heading">
                <h2>Email</h2>
                <Badge tone="brand">Available</Badge>
              </div>
              <p>Email delivery is handled by the organization mail configuration. The backend verifies each selected active recipient.</p>
            </article>
            <article className="card card--padded communication-channel-card">
              <div className="communication-card-heading">
                <h2>SMS</h2>
                <Badge tone={channels.sms.configured && channels.sms.enabled ? 'brand' : 'warning'}>
                  {channels.sms.configured && channels.sms.enabled ? 'Gateway configured' : 'Not ready'}
                </Badge>
              </div>
              <p>
                {channels.sms.configured
                  ? `${channels.sms.provider ?? 'SMS provider'}${channels.sms.sender_identity ? ` · ${channels.sms.sender_identity}` : ''}`
                  : 'An administrator must configure an SMS gateway in organization settings.'}
              </p>
            </article>
            <article className="card card--padded communication-channel-card">
              <div className="communication-card-heading">
                <h2>WhatsApp</h2>
                <Badge tone={channels.whatsapp.configured ? 'brand' : 'neutral'}>
                  {channels.whatsapp.onboarding_status ?? (channels.whatsapp.configured ? 'Configured' : 'Unavailable')}
                </Badge>
              </div>
              <p>WhatsApp settings can be inspected, but the backend has no WhatsApp message dispatch endpoint.</p>
            </article>
          </>
        ) : null}
      </section>

      <section className="card card--padded communication-usage">
        <div className="communication-section-heading">
          <div>
            <h2>Communication usage</h2>
            <p>Server-reported usage; invoices are accrued separately and no wallet or automatic charge is enabled.</p>
          </div>
        </div>
        {usageQuery.error ? (
          <ErrorState title="Unable to load communication usage" message={errorText(usageQuery.error)} action={
            <Button onClick={() => void usageQuery.refetch()} type="button" variant="secondary">Retry usage</Button>
          } />
        ) : usageQuery.isLoading ? (
          <LoadingIndicator label="Loading communication usage" />
        ) : usage ? (
          <>
            <dl className="communication-usage-summary">
              <div><dt>Recipients</dt><dd>{usage.summary.total_recipients}</dd></div>
              <div><dt>Estimated cost</dt><dd>{formatCost(usage.summary.total_estimated_cost_ngn, usage.summary.currency)}</dd></div>
              <div><dt>Server-reported cost</dt><dd>{formatCost(usage.summary.total_actual_cost_ngn, usage.summary.currency)}</dd></div>
            </dl>
            <p className="gatherly-muted">
              {usage.billing_policy.automatic_charges_authorized
                ? 'Automatic charges are enabled by the backend policy.'
                : 'The backend reports that automatic charges are not authorized.'}
              {' '}Reported totals may include estimates where provider actual cost is not yet available.
            </p>
            {usage.recent_records.length ? (
              <Table className="communication-usage-table">
                <TableHead>
                  <TableRow>
                    <TableHeader>Channel</TableHeader>
                    <TableHeader>Recipients</TableHeader>
                    <TableHeader>Dispatch / delivery</TableHeader>
                    <TableHeader>Estimated</TableHeader>
                    <TableHeader>Actual</TableHeader>
                    <TableHeader>Created</TableHeader>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {usage.recent_records.map((record) => (
                    <TableRow key={record.usage_id}>
                      <TableCell>{record.channel}</TableCell>
                      <TableCell>{record.recipient_count}</TableCell>
                      <TableCell>{record.dispatch_status} / {record.delivery_status}</TableCell>
                      <TableCell>{formatCost(record.estimated_cost, usage.summary.currency)}</TableCell>
                      <TableCell>{formatCost(record.actual_cost, usage.summary.currency)}</TableCell>
                      <TableCell>{displayDate(record.created_at)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) : <EmptyState title="No communication activity" description="The API returned no usage records for this period." />}
          </>
        ) : null}
      </section>

      {hasRecipientContext ? (
        <section className="communication-composers" aria-label="Send messages">
          {canSendEmail ? (
            <article className="card card--padded communication-composer">
              <h2>Send email</h2>
              <p>Email is sent immediately to selected active members with email addresses. Confirm before dispatch.</p>
              <div className="communication-compose-fields">
                <Input id="email-subject" label="Subject" maxLength={255} onChange={(event) => setSubject(event.target.value)} value={subject} />
                <label className="form-control" htmlFor="email-message">
                  <span>Message</span>
                  <textarea
                    className="form-control__input communication-message-input"
                    id="email-message"
                    maxLength={50_000}
                    onChange={(event) => setEmailMessage(event.target.value)}
                    value={emailMessage}
                  />
                </label>
              </div>
              <MemberPicker
                allowed={hasRecipientContext}
                branchId={branchId}
                checkedIds={emailRecipients}
                disabled={isEmailSending}
                onChange={updateRecipients}
                recipients="email"
                page={emailPage}
                search={emailSearch}
                setPage={setEmailPage}
                setSearch={setEmailSearch}
              />
              <div className="communication-form-actions">
                <span>{emailRecipients.length} recipient(s) selected</span>
                <Button
                  disabled={!subject.trim() || !emailMessage.trim() || !emailRecipients.length || isEmailSending}
                  onClick={() => {
                    setDispatchError('')
                    setConfirmationOpen(true)
                  }}
                  type="button"
                >
                  Review email
                </Button>
              </div>
            </article>
          ) : null}
          {canSendSms ? (
            <>
              <article className="card card--padded communication-composer">
                <h2>SMS dispatch unavailable</h2>
                <p>The inspected backend accepts SMS sends but does not check saved SMS opt-out records before dispatch. The frontend will not send messages until the backend enforces consent and provides a verifiable recipient-consent contract.</p>
                <p>Recent SMS delivery history remains available to roles permitted by the API.</p>
              </article>
              <WhatsAppHandoff branchId={branchId} key={branchId} />
            </>
          ) : null}
          {!canSendEmail && !canSendSms ? (
            <ErrorState title="Communication access restricted" message="Your organization role is not permitted to send email or SMS." />
          ) : null}
        </section>
      ) : (
        <section className="card card--padded">
          {branchQuery.error ? (
            <ErrorState title="Unable to load branches" message={errorText(branchQuery.error)} />
          ) : (
            <p>Select an authorized branch before loading recipients or using branch-scoped communication.</p>
          )}
        </section>
      )}

      {emailResult ? (
        <section className="card card--padded communication-dispatch-result" aria-label="Email dispatch result">
          <h2>Email dispatch result</h2>
          <p>Backend reported {emailResult.sent} sent and {emailResult.failed} failed out of {emailResult.total} recipients.</p>
          {emailResult.results.some((result) => result.status !== 'sent') ? (
            <ul>{emailResult.results.filter((result) => result.status !== 'sent').map((result, index) => (
              <li key={`${result.member_id}-${index}`}>{result.member_name}: {result.error_message ?? result.status}</li>
            ))}</ul>
          ) : null}
        </section>
      ) : null}
      {canSendSms ? (
        <section className="card card--padded communication-history">
          <h2>Recent SMS history</h2>
          {historyQuery.error ? (
            <ErrorState title="Unable to load SMS history" message={errorText(historyQuery.error)} action={
              <Button onClick={() => void historyQuery.refetch()} type="button" variant="secondary">Retry history</Button>
            } />
          ) : historyQuery.isLoading ? (
            <LoadingIndicator label="Loading SMS history" />
          ) : !historyQuery.data?.length ? (
            <EmptyState title="No SMS history" description="The backend returned no SMS records for this branch context." />
          ) : (
            <Table>
              <TableHead>
                <TableRow>
                  <TableHeader>Member</TableHeader>
                  <TableHeader>Recipient</TableHeader>
                  <TableHeader>Status</TableHeader>
                  <TableHeader>Message</TableHeader>
                  <TableHeader>Created</TableHeader>
                </TableRow>
              </TableHead>
              <TableBody>
                {historyQuery.data.map((record) => (
                  <TableRow key={record.sms_message_id}>
                    <TableCell>{record.member_name}</TableCell>
                    <TableCell>{record.recipient}</TableCell>
                    <TableCell><Badge tone={record.status === 'sent' || record.status === 'queued' ? 'brand' : 'warning'}>{record.status}</Badge></TableCell>
                    <TableCell>{record.message_body}</TableCell>
                    <TableCell>{displayDate(record.created_at)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </section>
      ) : null}

      <Modal
        onClose={closeSendDialog}
        open={confirmationOpen}
        title="Confirm email dispatch?"
      >
        <p className="communication-confirmation">
          Send this email to {emailRecipients.length} selected active member(s)? The email service has no request idempotency key. Only contact members who have consented under your organization's policy.
        </p>
        {dispatchError ? <div className="gatherly-error" role="alert">{dispatchError}</div> : null}
        <div className="gatherly-form__actions">
          <Button onClick={closeSendDialog} type="button" variant="secondary">Cancel</Button>
          <Button
            disabled={isEmailSending}
            onClick={() => void confirmDispatch()}
            type="button"
            variant="danger"
          >
            {isEmailSending ? 'Sending…' : 'Confirm and send'}
          </Button>
        </div>
      </Modal>
    </div>
  )
}
