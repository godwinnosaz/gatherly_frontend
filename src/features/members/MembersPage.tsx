import {
  Building2,
  ChevronLeft,
  ChevronRight,
  Eye,
  Mail,
  MessageCircle,
  Phone,
  Plus,
  RefreshCw,
  Search,
  UserRound,
  UsersRound,
} from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { ApiError } from '../../shared/api/api-error'
import { useTenantAuth } from '../../shared/auth/AuthProviders'
import { hasAnyTenantPermission, hasTenantPermission, isOrganizationWideTenantUser } from '../../shared/auth/tenant-access'
import { Badge } from '../../shared/components/Badge'
import { Button } from '../../shared/components/Button'
import { EmptyState, ErrorState, LoadingIndicator } from '../../shared/components/Feedback'
import { PageHeader } from '../../shared/components/PageHeader'
import {
  assignMemberToBranch,
  createMember,
  getMember,
  getMemberBranches,
  getMemberDepartments,
  getMembers,
  membersQueryKey,
  MemberWorkflowError,
  removeMemberFromBranch,
  sendBulkMemberEmail,
  sendBulkMemberSms,
  updateMember,
  type MemberBranch,
  type MemberRecord,
  type MemberStatus,
  type NewMemberInput,
} from './members-api'

const pageSize = 25
const statuses: MemberStatus[] = ['active', 'inactive', 'archived', 'pending']

const memberFormSchema = z.object({
    first_name: z.string().trim().min(1, 'Enter the member’s first name.'),
    last_name: z.string().trim(),
    email: z.string().trim().superRefine((value, context) => {
      if (value && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
        context.addIssue({
          code: 'custom',
          message: 'Enter a valid email address.',
        })
      }
    }),
    phone: z.string().trim(),
    date_of_birth: z.string(),
    branchId: z.string(),
    departmentId: z.string(),
    status: z.enum(['active', 'inactive', 'archived', 'pending']),
  })

type MemberFormValues = z.infer<typeof memberFormSchema>

type MemberMutation =
  | { type: 'create'; input: NewMemberInput }
  | { type: 'update'; memberId: string; branchId: string; payload: Record<string, unknown> }
  | { type: 'assign-branch'; memberId: string; branchId: string }
  | { type: 'remove-branch'; memberId: string; branchId: string }

function display(value: unknown, fallback = 'Not provided'): string {
  return typeof value === 'string' && value.trim() ? value : fallback
}

function getErrorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message
  return error instanceof Error ? error.message : 'The request could not be completed.'
}

function memberName(member: Pick<MemberRecord, 'first_name' | 'last_name'>): string {
  return `${member.first_name} ${member.last_name}`.trim()
}

function memberInitials(member: Pick<MemberRecord, 'first_name' | 'last_name'>): string {
  return `${member.first_name.trim().charAt(0)}${member.last_name.trim().charAt(0)}`.toUpperCase() || 'M'
}

function contactNumber(member: MemberRecord): string {
  const raw = (member.phone ?? '').trim()
  const digits = raw.replace(/[^0-9]/g, '')
  if (!digits) return ''
  if (raw.startsWith('+')) return digits
  if (digits.startsWith('0')) return `234${digits.slice(1)}`
  return digits
}

function whatsAppLink(member: MemberRecord, customMessage?: string): string {
  const message = customMessage?.trim() || `Hello ${memberName(member)}, I'm reaching out to you from your fellowship. How are you?`
  return `https://wa.me/${contactNumber(member)}?text=${encodeURIComponent(message)}`
}

function personalizeWhatsAppMessage(template: string, member: MemberRecord): string {
  return template
    .replaceAll('{first_name}', member.first_name)
    .replaceAll('{last_name}', member.last_name)
    .replaceAll('{full_name}', memberName(member))
    .replaceAll('{phone}', member.phone ?? '')
}

function smsLink(member: MemberRecord): string {
  const message = `Hello ${memberName(member)}, I'm reaching out to you from your fellowship. How are you?`
  return `sms:${contactNumber(member)}?body=${encodeURIComponent(message)}`
}

function emailLink(member: MemberRecord): string {
  const subject = 'A message from your fellowship'
  const body = `Hello ${memberName(member)},\n\nI'm reaching out to you from your fellowship. How are you?`
  return `mailto:${encodeURIComponent(member.email ?? '')}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
}

function memberBranchesLabel(member: MemberRecord): string {
  const names = member.branches?.map((branch) => branch.branch_name).filter(Boolean) ?? []
  return member.branch_name || names.join(', ') || 'Not provided'
}

function memberDepartmentLabel(member: MemberRecord): string {
  const names = member.departments?.map((department) => department.name).filter(Boolean) ?? []
  return member.department_name || names.join(', ') || 'Not provided'
}

type CsvMemberRow = { first_name: string; last_name: string; email: string; phone: string; date_of_birth: string }
function parseCsvRows(source: string): CsvMemberRow[] {
  const rows: string[][] = []; let row: string[] = []; let cell = ''; let quoted = false
  for (let i = 0; i < source.length; i += 1) {
    const char = source[i]
    if (char === '"' && quoted && source.charAt(i + 1) === '"') { cell += '"'; i += 1 }
    else if (char === '"') quoted = !quoted
    else if (char === ',' && !quoted) { row.push(cell.trim()); cell = '' }
    else if ((char === '\n' || char === '\r') && !quoted) {
      if (char === '\r' && source.charAt(i + 1) === '\n') i += 1
      row.push(cell.trim()); if (row.some((v) => v !== '')) rows.push(row); row = []; cell = ''
    } else cell += char
  }
  if (quoted) throw new Error('The CSV contains an unclosed quoted field.')
  row.push(cell.trim()); if (row.some((v) => v !== '')) rows.push(row)
  if (rows.length < 2) throw new Error('Add a header row and at least one member.')
  const headers = rows[0]!.map((v) => v.toLowerCase().replace(/[\s-]+/g, '_'))
  const col = (name: string) => headers.indexOf(name)
  if (col('first_name') < 0 || col('email') < 0) throw new Error('CSV headers must include first_name and email. Download the template for the supported format.')
  return rows.slice(1).map((values, index) => {
    const get = (position: number) => position < 0 ? '' : (values[position] ?? '').trim()
    const first_name = get(col('first_name')), email = get(col('email'))
    if (!first_name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Row ' + (index + 2) + ' needs a first_name and valid email address.')
    return { first_name, last_name: get(col('last_name')), email, phone: get(col('phone')), date_of_birth: get(col('date_of_birth')) }
  })
}
function downloadMemberCsvTemplate() {
  const blob = new Blob(['first_name,last_name,email,phone,date_of_birth\nAda,Lovelace,ada@example.com,+2348012345678,1815-12-10\n'], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob); const anchor = document.createElement('a')
  anchor.href = url; anchor.download = 'gatherly-members-template.csv'; anchor.click(); URL.revokeObjectURL(url)
}
function memberStatusTone(status: string): 'brand' | 'neutral' | 'warning' {
  if (status === 'active') return 'brand'
  if (status === 'pending') return 'warning'
  return 'neutral'
}

function isPrimaryMembership(value: MemberBranch['is_primary']): boolean {
  return value === true || value === 1 || value === '1'
}

function Field({
  label,
  error,
  children,
}: {
  label: string
  error?: string
  children: ReactNode
}) {
  return (
    <label className="members-field">
      <span>{label}</span>
      {children}
      {error ? <small className="form-control__error">{error}</small> : null}
    </label>
  )
}

function InlineError({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  return (
    <ErrorState
      title="Unable to load members"
      message={getErrorMessage(error)}
      action={
        <Button onClick={onRetry} type="button" variant="secondary">
          <RefreshCw aria-hidden="true" size={16} />
          Retry
        </Button>
      }
    />
  )
}

export function MembersPage() {
  const queryClient = useQueryClient()
  const { user } = useTenantAuth()
  const isOrganizationWide = isOrganizationWideTenantUser(user)
  const canCreateOrEdit = hasAnyTenantPermission(user, 'members.create', 'members.update')
  const canAssignBranch = hasTenantPermission(user, 'branches.assign')

  const [branchId, setBranchId] = useState('')
  const [status, setStatus] = useState<MemberStatus | 'all'>('all')
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [selectedMemberId, setSelectedMemberId] = useState('')
  const [createOpen, setCreateOpen] = useState(false)
  const [importOpen, setImportOpen] = useState(false)
  const [csvRows, setCsvRows] = useState<CsvMemberRow[]>([])
  const [csvError, setCsvError] = useState('')
  const [csvBusy, setCsvBusy] = useState(false)
  const [editOpen, setEditOpen] = useState(false)
  const [selectedBranchToAdd, setSelectedBranchToAdd] = useState('')
  const [notice, setNotice] = useState('')
  const [actionError, setActionError] = useState('')
  const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>([])
  const [bulkChannel, setBulkChannel] = useState<'email' | 'sms' | null>(null)
  const [bulkSubject, setBulkSubject] = useState('')
  const [bulkMessage, setBulkMessage] = useState('')
  const [bulkBusy, setBulkBusy] = useState(false)
  const [bulkWhatsAppOpen, setBulkWhatsAppOpen] = useState(false)
  const [bulkWhatsAppMessage, setBulkWhatsAppMessage] = useState('Hello {first_name}, we are reaching out from your fellowship. How are you?')

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearch(searchInput.trim())
      setPage(1)
    }, 250)
    return () => window.clearTimeout(timer)
  }, [searchInput])

  const branchesQuery = useQuery({
    queryKey: [...membersQueryKey, 'branches'],
    queryFn: getMemberBranches,
  })
  const departmentsQuery = useQuery({
    queryKey: [...membersQueryKey, 'departments'],
    queryFn: getMemberDepartments,
  })
  const branchContextId =
    branchId || (!isOrganizationWide ? branchesQuery.data?.[0]?.branch_id ?? '' : '')
  const hasBranchContext = isOrganizationWide || Boolean(branchContextId)
  const membersQueryResult = useQuery({
    queryKey: [
      ...membersQueryKey,
      { page, limit: pageSize, search, status, branchId: branchContextId || null },
    ],
    queryFn: () =>
      getMembers({
        page,
        limit: pageSize,
        search,
        status,
        branchId: branchContextId,
      }),
    enabled: hasBranchContext,
  })
  const memberQuery = useQuery({
    queryKey: [...membersQueryKey, 'profile', selectedMemberId, branchContextId || null],
    queryFn: () => getMember(selectedMemberId, branchContextId),
    enabled: Boolean(selectedMemberId) && hasBranchContext,
  })

  const mutation = useMutation({
    mutationFn: async (command: MemberMutation) => {
      switch (command.type) {
        case 'create':
          return createMember(command.input)
        case 'update':
          await updateMember(command.memberId, command.payload, command.branchId)
          return undefined
        case 'assign-branch':
          await assignMemberToBranch(command.memberId, command.branchId)
          return undefined
        case 'remove-branch':
          await removeMemberFromBranch(command.memberId, command.branchId)
          return undefined
      }
    },
    onSettled: async () => {
      await queryClient.invalidateQueries({ queryKey: membersQueryKey })
    },
  })

  const branches = branchesQuery.data ?? []
  const departments = departmentsQuery.data?.filter((department) => department.status === 'active') ?? []
  const members = membersQueryResult.data?.members ?? []
  const selectedMembers = members.filter((member) => selectedMemberIds.includes(member.member_id))
  const pagination = membersQueryResult.data?.pagination
  const selectedMember = memberQuery.data
  const availableBranches = branches.filter(
    (branch) => !selectedMember?.branches?.some((membership) => membership.branch_id === branch.branch_id),
  )

  async function runMutation(command: MemberMutation): Promise<MemberRecord | true | null> {
    setActionError('')
    setNotice('')
    try {
      const result = await mutation.mutateAsync(command)
      return command.type === 'create' ? (result as MemberRecord) : true
    } catch (error) {
      setActionError(getErrorMessage(error))
      if (error instanceof MemberWorkflowError && error.memberCreated) {
        setCreateOpen(false)
        if (error.memberId) setSelectedMemberId(error.memberId)
      }
      return null
    }
  }

  async function handleCreate(values: MemberFormValues) {
    const result = await runMutation({
      type: 'create',
      input: {
        first_name: values.first_name,
        last_name: values.last_name,
        email: values.email,
        phone: values.phone,
        date_of_birth: values.date_of_birth,
        branchId: values.branchId,
        departmentId: values.departmentId,
      },
    })
    if (result && result !== true) {
      setCreateOpen(false)
      setSelectedMemberId(result.member_id)
      setNotice(
        result.cross_tenant_contact_match
          ? `${memberName(result)} was added. Matching contact information was found elsewhere on Gatherly; other organization details remain private.`
          : `${memberName(result)} was added.`,
      )
    }
  }

  async function handleEdit(values: MemberFormValues) {
    if (!selectedMember) return
    if (
      values.status === 'archived' &&
      selectedMember.status !== 'archived' &&
      !window.confirm(`Archive ${memberName(selectedMember)}? This changes the membership status; it does not delete the record.`)
    ) {
      return
    }
    const result = await runMutation({
      type: 'update',
      memberId: selectedMember.member_id,
      branchId: branchContextId,
      payload: {
        first_name: values.first_name,
        last_name: values.last_name,
        email: values.email || null,
        phone: values.phone || null,
        date_of_birth: values.date_of_birth || null,
        status: values.status,
        department_id: values.departmentId,
      },
    })
    if (result) {
      setEditOpen(false)
      setNotice(`${memberName(selectedMember)} was updated.`)
    }
  }

  function chooseBranchContext(value: string) {
    setSelectedMemberIds([])
    setBranchId(value)
    setPage(1)
    setSelectedMemberId('')
    setEditOpen(false)
  }

  async function sendBulkCampaign() {
    if (!bulkChannel || selectedMemberIds.length === 0 || !bulkMessage.trim()) return
    if (bulkChannel === 'email' && !bulkSubject.trim()) return
    setBulkBusy(true)
    setActionError('')
    setNotice('')
    try {
      if (bulkChannel === 'email') {
        await sendBulkMemberEmail({ member_ids: selectedMemberIds, subject: bulkSubject, message: bulkMessage })
      } else {
        await sendBulkMemberSms({ member_ids: selectedMemberIds, message: bulkMessage })
      }
      setNotice(bulkChannel.toUpperCase() + ' campaign submitted for ' + selectedMemberIds.length + ' selected members.')
      setSelectedMemberIds([])
      setBulkChannel(null)
      setBulkSubject('')
      setBulkMessage('')
    } catch (error) {
      setActionError(getErrorMessage(error))
    } finally {
      setBulkBusy(false)
    }
  }

  const directoryLoading =
    (!isOrganizationWide && branchesQuery.isLoading) ||
    (hasBranchContext && membersQueryResult.isLoading)
  const directoryError =
    (!isOrganizationWide ? branchesQuery.error : null) ||
    (hasBranchContext ? membersQueryResult.error : null)
  const noBranchAccess =
    !isOrganizationWide && branchesQuery.isSuccess && branchesQuery.data.length === 0

  return (
    <div className="members-page">
      <PageHeader
        title="Members"
        description="Search and manage member profiles within your authorized organization and branch scope."
        action={
          canCreateOrEdit ? (
            <Button
              disabled={mutation.isPending || (!isOrganizationWide && (!branchContextId || branches.length === 0))}
              onClick={() => {
                setActionError('')
                setCreateOpen(true)
              }}
              type="button"
            >
              <Plus aria-hidden="true" size={16} />
              Add member
            </Button>
          ) : undefined
        }
      />

      <div className="members-context">
        <Building2 aria-hidden="true" size={16} />
        <span>
          {isOrganizationWide
            ? branchContextId
              ? `Viewing members in ${branches.find((branch) => branch.branch_id === branchContextId)?.name ?? 'the selected branch'}.`
              : 'Viewing members across all branches you are authorized to access.'
            : `Branch-scoped access${branchContextId ? `: ${branches.find((branch) => branch.branch_id === branchContextId)?.name ?? 'selected branch'}` : ' is being resolved'}.`}
        </span>
      </div>

      {notice ? <div className="members-notice" role="status">{notice}</div> : null}
      {actionError ? <div className="auth-form__error members-error" role="alert">{actionError}</div> : null}

      {importOpen ? (
        <div className="members-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !csvBusy) setImportOpen(false) }}>
          <div aria-labelledby="member-import-title" aria-modal="true" className="members-modal" role="dialog">
            <section className="card card--padded members-form">
              <div className="members-form__heading"><div><h2 id="member-import-title">Import members from CSV</h2><p>Validate the file before creating records.</p></div><button className="button button--ghost button--small" disabled={csvBusy} onClick={() => setImportOpen(false)} type="button">Close</button></div>
              <p className="members-muted">Required: first_name, email. Optional: last_name, phone, date_of_birth. Maximum file size: 2 MB. Rows are imported into the current branch scope.</p>
              <Button onClick={downloadMemberCsvTemplate} type="button" variant="secondary">Download CSV template</Button>
              <label className="members-field"><span>Choose CSV file</span><input accept=".csv,text/csv" disabled={csvBusy} onChange={(event) => { const file = event.target.files?.[0]; setCsvRows([]); setCsvError(''); if (!file) return; if (file.size > 2 * 1024 * 1024) { setCsvError('CSV files must be 2 MB or smaller.'); return } void file.text().then((value) => setCsvRows(parseCsvRows(value))).catch((error: unknown) => setCsvError(error instanceof Error ? error.message : 'Unable to read this CSV file.')) }} type="file" /></label>
              {csvError ? <div className="auth-form__error" role="alert">{csvError}</div> : null}
              {csvRows.length ? <div className="members-notice" role="status">{csvRows.length} valid rows ready. No members have been created yet.</div> : null}
              {csvRows.length ? <div className="members-csv-preview"><h3>Import preview</h3><ul>{csvRows.slice(0, 5).map((row) => <li key={row.email}><strong>{row.first_name} {row.last_name}</strong> — {row.email}{row.phone ? " · " + row.phone : ""}</li>)}</ul>{csvRows.length > 5 ? <p className="members-muted">And {csvRows.length - 5} more valid rows.</p> : null}</div> : null}
              {csvRows.length ? <div className="members-form__actions"><Button disabled={csvBusy} onClick={() => setImportOpen(false)} type="button" variant="secondary">Cancel</Button><Button disabled={csvBusy || (!isOrganizationWide && !branchContextId)} onClick={() => { setCsvBusy(true); setCsvError(''); void (async () => { let created = 0; const failures: string[] = []; for (const [index, member] of csvRows.entries()) { try { await createMember({ ...member, branchId: branchContextId, departmentId: '' }); created += 1 } catch (error) { failures.push('Row ' + (index + 2) + ': ' + (error instanceof Error ? error.message : 'creation failed')) } } await queryClient.invalidateQueries({ queryKey: membersQueryKey }); setCsvBusy(false); if (failures.length) setCsvError(created + ' created; ' + failures.length + ' failed. ' + failures.slice(0, 5).join(' | ')); else { setImportOpen(false); setNotice(created + ' members imported successfully.') } })() }} type="button">{csvBusy ? 'Importing…' : 'Import ' + csvRows.length + ' members'}</Button></div> : null}
            </section>
          </div>
        </div>
      ) : null}
      {createOpen ? (
        <div className="members-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setCreateOpen(false) }}>
          <div aria-labelledby="add-member-title" aria-modal="true" className="members-modal" role="dialog">
        <MemberForm
          branches={branches}
          departments={departments}
          departmentsError={departmentsQuery.error}
          branchRequired={!isOrganizationWide}
          disabled={mutation.isPending}
          initialBranchId={branchContextId}
          onCancel={() => setCreateOpen(false)}
          onSubmit={handleCreate}
        />
          </div>
        </div>
      ) : null}

      {canCreateOrEdit ? <div className="members-directory__heading"><Button onClick={() => { setCsvError(""); setCsvRows([]); setImportOpen(true) }} type="button" variant="secondary">Import members from CSV</Button></div> : null}
      <section aria-label="Member directory" className="card card--padded members-directory">
        <div className="members-directory__heading">
          <div>
            <h2>Member directory</h2>
            <p>
              {pagination
                ? `Showing ${members.length ? (page - 1) * pageSize + 1 : 0}–${Math.min(page * pageSize, pagination.total)} of ${pagination.total}`
                : 'Member results are loaded from the tenant API.'}
            </p>
          </div>
          <Badge><UsersRound aria-hidden="true" size={14} /> {pagination?.total ?? '—'} total</Badge>
        </div>

        <div className="members-filters">
          <label className="members-search">
            <Search aria-hidden="true" size={17} />
            <span className="sr-only">Search members</span>
            <input
              aria-label="Search members"
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="Search name, email or phone"
              value={searchInput}
            />
          </label>
          <label className="members-filter">
            <span>Status</span>
            <select
              onChange={(event) => {
                setStatus(event.target.value as MemberStatus | 'all')
                setPage(1)
              }}
              value={status}
            >
              <option value="all">All statuses</option>
              {statuses.map((memberStatus) => (
                <option key={memberStatus} value={memberStatus}>
                  {memberStatus.charAt(0).toUpperCase() + memberStatus.slice(1)}
                </option>
              ))}
            </select>
          </label>
          <label className="members-filter">
            <span>Branch</span>
            <select
              disabled={branchesQuery.isLoading || Boolean(branchesQuery.error) || !isOrganizationWide}
              onChange={(event) => chooseBranchContext(event.target.value)}
              value={branchContextId}
            >
              {isOrganizationWide ? <option value="">All accessible branches</option> : null}
              {branches.map((branch) => (
                <option key={branch.branch_id} value={branch.branch_id}>{branch.name}</option>
              ))}
            </select>
          </label>
        </div>
        {members.length > 0 ? (
          <div className="members-directory__heading" aria-label="Bulk member actions">
            <div><strong>{selectedMemberIds.length} selected</strong><button className="button button--ghost button--small" type="button" onClick={() => setSelectedMemberIds(selectedMemberIds.length === members.length ? [] : members.map((member) => member.member_id))}>{selectedMemberIds.length === members.length ? 'Clear selection' : 'Select this page'}</button></div>
            <div className="gatherly-page-actions">
              <Button disabled={!selectedMemberIds.length} onClick={() => { setBulkChannel('email'); setBulkSubject(''); setBulkMessage('') }} type="button" variant="secondary"><Mail aria-hidden="true" size={16} /> Email selected</Button>
              <Button disabled={!selectedMemberIds.length} onClick={() => { setBulkChannel('sms'); setBulkMessage('') }} type="button" variant="secondary"><MessageCircle aria-hidden="true" size={16} /> SMS selected</Button>
              <Button disabled={!selectedMemberIds.length} onClick={() => setBulkWhatsAppOpen(true)} type="button" variant="secondary"><MessageCircle aria-hidden="true" size={16} /> WhatsApp selected</Button>
            </div>
          </div>
        ) : null}
        {bulkChannel ? (
          <div className="card card--padded members-form" role="dialog" aria-modal="true" aria-label={'Bulk ' + bulkChannel + ' composer'}>
            <div className="members-form__heading"><div><h3>Send {bulkChannel.toUpperCase()} to {selectedMemberIds.length} members</h3><p>Recipients are checked again by the API against your organization and branch access.</p></div><button className="button button--ghost button--small" type="button" disabled={bulkBusy} onClick={() => setBulkChannel(null)}>Close</button></div>
            {bulkChannel === 'email' ? <Field label="Email subject"><input className="form-control__input" maxLength={255} value={bulkSubject} onChange={(event) => setBulkSubject(event.target.value)} /></Field> : null}
            <Field label="Message"><textarea className="form-control__input" rows={5} maxLength={bulkChannel === 'sms' ? 1600 : 50000} value={bulkMessage} onChange={(event) => setBulkMessage(event.target.value)} placeholder="Write your message..." /></Field>
            {bulkChannel === 'sms' ? <p className="members-muted">SMS requires an enabled httpSMS gateway. Supported variables: {'{first_name}'}, {'{last_name}'}, {'{full_name}'}, {'{phone}'}, {'{church_name}'}.</p> : <p className="members-muted">Email delivery depends on the organization’s configured email service.</p>}
            <div className="members-form__actions"><Button disabled={bulkBusy} onClick={() => setBulkChannel(null)} type="button" variant="secondary">Cancel</Button><Button disabled={bulkBusy || !bulkMessage.trim() || (bulkChannel === 'email' && !bulkSubject.trim())} onClick={() => void sendBulkCampaign()} type="button">{bulkBusy ? 'Submitting...' : 'Send campaign'}</Button></div>
          </div>
        ) : null}
        {bulkWhatsAppOpen ? (
          <section className="card card--padded members-form" role="dialog" aria-modal="true" aria-label="Prepare WhatsApp messages">
            <div className="members-form__heading">
              <div><h3>Prepare WhatsApp messages</h3><p>Open a separate chat for each selected member. Messages are not sent automatically.</p></div>
              <button className="button button--ghost button--small" type="button" onClick={() => setBulkWhatsAppOpen(false)}>Close</button>
            </div>
            <Field label="Message template">
              <textarea className="form-control__input" rows={4} maxLength={4000} value={bulkWhatsAppMessage} onChange={(event) => setBulkWhatsAppMessage(event.target.value)} />
            </Field>
            <p className="members-muted">Personalization: {'{first_name}'}, {'{last_name}'}, {'{full_name}'}, {'{phone}'}. Contact only members who have agreed to receive WhatsApp messages.</p>
            <ul className="members-contact-list">
              {selectedMembers.map((member) => (
                <li key={member.member_id}>
                  <span><strong>{memberName(member)}</strong><small>{member.phone || 'No phone number recorded'}</small></span>
                  {contactNumber(member) ? (
                    <a className="button button--secondary button--small" href={whatsAppLink(member, personalizeWhatsAppMessage(bulkWhatsAppMessage, member))} target="_blank" rel="noreferrer">Open WhatsApp</a>
                  ) : <span className="members-muted">Unavailable</span>}
                </li>
              ))}
            </ul>
            <div className="members-form__actions"><Button onClick={() => setBulkWhatsAppOpen(false)} type="button" variant="secondary">Done</Button></div>
          </section>
        ) : null}
        {isOrganizationWide && branchesQuery.error ? (
          <p className="members-muted">Branch filtering is unavailable; the directory can still show organization-wide results.</p>
        ) : null}

        {directoryLoading ? (
          <LoadingIndicator label="Loading member directory" />
        ) : directoryError ? (
          <InlineError
            error={directoryError}
            onRetry={() => {
              void branchesQuery.refetch()
              if (hasBranchContext) void membersQueryResult.refetch()
            }}
          />
        ) : noBranchAccess ? (
          <EmptyState
            title="No branch access"
            description="Your account has no active branch assignment, so the member directory cannot be queried."
          />
        ) : !hasBranchContext ? (
          <LoadingIndicator label="Selecting your authorized branch" />
        ) : members.length === 0 ? (
          <EmptyState
            title="No members found"
            description={
              search || status !== 'all'
                ? 'No members match the current search and filters.'
                : 'The API returned no members in this account scope.'
            }
          />
        ) : (
          <>
            <div aria-label="Member results" className="members-card-grid">
              {members.map((member) => (
                <article className="members-card" key={member.member_id}>
                  <div className="members-card__topline">
                    <span className="members-card__id">ID · {member.member_id.slice(0, 8)}</span>
                    <Badge tone={memberStatusTone(member.status)}>{member.status}</Badge>
                  </div>
                  <div className="members-card__identity">
                    <span aria-hidden="true" className="members-avatar members-avatar--card">{memberInitials(member)}</span>
                    <div className="members-card__person">
                      <strong>{memberName(member)}</strong>
                      <span>{memberDepartmentLabel(member)}</span>
                    </div>
                  </div>
                  <div className="members-card__details">
                    <div className="members-card__detail">
                      <Mail aria-hidden="true" size={16} />
                      <span>{display(member.email, 'No email provided')}</span>
                    </div>
                    <div className="members-card__detail">
                      <Phone aria-hidden="true" size={16} />
                      <span>{display(member.phone, 'No phone provided')}</span>
                    </div>
                    <div className="members-card__detail">
                      <Building2 aria-hidden="true" size={16} />
                      <span>{memberBranchesLabel(member)}</span>
                    </div>
                  </div>
                  <div className="members-card__footer">
                    <span className="members-card__member-label">Fellowship member</span>
                    <Button
                      onClick={() => {
                        setSelectedMemberId(member.member_id)
                        setEditOpen(false)
                        setActionError('')
                      }}
                      type="button"
                      variant="secondary"
                    >
                      <Eye aria-hidden="true" size={15} />
                      View profile
                    </Button>
                  </div>
                </article>
              ))}
            </div>
            {pagination ? (
              <nav aria-label="Member directory pages" className="members-pagination">
                <Button
                  disabled={page <= 1 || membersQueryResult.isFetching}
                  onClick={() => setPage((current) => Math.max(1, current - 1))}
                  type="button"
                  variant="secondary"
                >
                  <ChevronLeft aria-hidden="true" size={16} /> Previous
                </Button>
                <span>Page {pagination.page} of {pagination.pages}</span>
                <Button
                  disabled={page >= pagination.pages || membersQueryResult.isFetching}
                  onClick={() => setPage((current) => Math.min(pagination.pages, current + 1))}
                  type="button"
                  variant="secondary"
                >
                  Next <ChevronRight aria-hidden="true" size={16} />
                </Button>
              </nav>
            ) : null}
          </>
        )}
      </section>

      {selectedMemberId ? (
        <div className="members-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) { setSelectedMemberId(''); setEditOpen(false); setSelectedBranchToAdd('') } }}>
        <div aria-label="Member profile dialog" aria-modal="true" className="members-modal members-modal--profile" role="dialog">
        <MemberProfile
          member={selectedMember}
          loading={memberQuery.isLoading}
          error={memberQuery.error}
          branches={branches}
          departments={departments}
          departmentsError={departmentsQuery.error}
          branchRequired={!isOrganizationWide}
          canEdit={canCreateOrEdit}
          canAssignBranch={canAssignBranch}
          disabled={mutation.isPending}
          editing={editOpen}
          availableBranches={availableBranches}
          selectedBranchToAdd={selectedBranchToAdd}
          onSelectBranchToAdd={setSelectedBranchToAdd}
          onStartEdit={() => setEditOpen(true)}
          onCancelEdit={() => setEditOpen(false)}
          onSubmitEdit={handleEdit}
          onClose={() => {
            setSelectedMemberId('')
            setEditOpen(false)
            setSelectedBranchToAdd('')
          }}
          onAssignBranch={(targetBranchId) => {
            void runMutation({
              type: 'assign-branch',
              memberId: selectedMemberId,
              branchId: targetBranchId,
            }).then((result) => {
              if (result) setNotice('Branch association updated.')
            })
          }}
          onRemoveBranch={(targetBranchId) => {
            const name = memberName(selectedMember ?? { first_name: 'this', last_name: 'member' })
            if (window.confirm(`Remove ${name} from this branch?`)) {
              void runMutation({
                type: 'remove-branch',
                memberId: selectedMemberId,
                branchId: targetBranchId,
              }).then((result) => {
                if (result) setNotice('Branch association removed.')
              })
            }
          }}
        />
        </div>
        </div>
      ) : null}
    </div>
  )
}

function MemberForm({
  member,
  branches,
  departments,
  departmentsError,
  branchRequired,
  disabled,
  initialBranchId = '',
  onCancel,
  onSubmit,
}: {
  member?: MemberRecord
  branches: { branch_id: string; name: string; status: string }[]
  departments: { department_id: string; name: string; status: string }[]
  departmentsError: unknown
  branchRequired: boolean
  disabled: boolean
  initialBranchId?: string
  onCancel: () => void
  onSubmit: (values: MemberFormValues) => void
}) {
  const isEdit = Boolean(member)
  const currentDepartmentId =
    member?.department_id ?? member?.departments?.[0]?.department_id ?? ''
  const {
    formState: { errors },
    handleSubmit,
    register,
    setError,
  } = useForm<MemberFormValues>({
    resolver: zodResolver(memberFormSchema),
    defaultValues: {
      first_name: member?.first_name ?? '',
      last_name: member?.last_name ?? '',
      email: member?.email ?? '',
      phone: member?.phone ?? '',
      date_of_birth: member?.date_of_birth?.slice(0, 10) ?? '',
      branchId: initialBranchId,
      departmentId: currentDepartmentId,
      status: member?.status ?? 'active',
    },
  })

  function submit(values: MemberFormValues) {
    if (!isEdit && !values.email) {
      setError('email', { type: 'manual', message: 'Enter an email address to create a member.' })
      return
    }
    if (!isEdit && branchRequired && !values.branchId) {
      setError('branchId', { type: 'manual', message: 'Select an accessible branch.' })
      return
    }
    onSubmit(values)
  }

  return (
    <form className="card card--padded members-form" noValidate onSubmit={handleSubmit(submit)}>
      <div className="members-form__heading">
        <div>
          <h2>{isEdit ? `Edit ${memberName(member!)}` : 'Add a member'}</h2>
          <p>
            {isEdit
              ? 'Update supported profile fields and membership status.'
              : 'This creates a member profile only. It does not create a login account.'}
          </p>
        </div>
        <button className="button button--ghost button--small" onClick={onCancel} type="button">Cancel</button>
      </div>
      <div className="members-form__grid">
        <Field error={errors.first_name?.message} label="First name">
          <input autoComplete="given-name" className="form-control__input" {...register('first_name')} />
        </Field>
        <Field error={errors.last_name?.message} label="Last name">
          <input autoComplete="family-name" className="form-control__input" {...register('last_name')} />
        </Field>
        <Field error={errors.email?.message} label="Email">
          <input autoComplete="email" className="form-control__input" type="email" {...register('email')} />
        </Field>
        <Field error={errors.phone?.message} label="Phone">
          <input autoComplete="tel" className="form-control__input" type="tel" {...register('phone')} />
        </Field>
        <Field error={errors.date_of_birth?.message} label="Date of birth">
          <input className="form-control__input" type="date" {...register('date_of_birth')} />
        </Field>
        {!isEdit ? (
          <Field error={errors.branchId?.message} label={`Branch${branchRequired ? ' (required for your account)' : ''}`}>
            <select className="form-control__input" required={branchRequired} {...register('branchId')}>
              {!branchRequired ? <option value="">No branch association</option> : null}
              {branches.map((branch) => (
                <option key={branch.branch_id} value={branch.branch_id}>{branch.name}</option>
              ))}
            </select>
          </Field>
        ) : null}
        <Field label="Department">
          <select
            className="form-control__input"
            disabled={Boolean(departmentsError)}
            {...register('departmentId')}
          >
            <option value="">No department association</option>
            {departments.map((department) => (
              <option key={department.department_id} value={department.department_id}>
                {department.name}
              </option>
            ))}
          </select>
          {departmentsError ? <small>Department data could not be loaded.</small> : null}
        </Field>
        {isEdit ? (
          <Field label="Membership status">
            <select className="form-control__input" {...register('status')}>
              {statuses.map((memberStatus) => (
                <option key={memberStatus} value={memberStatus}>
                  {memberStatus.charAt(0).toUpperCase() + memberStatus.slice(1)}
                </option>
              ))}
            </select>
          </Field>
        ) : null}
      </div>
      <div className="members-form__actions">
        <Button disabled={disabled || (branchRequired && branches.length === 0)} type="submit">
          {disabled ? 'Saving…' : isEdit ? 'Save changes' : 'Create member'}
        </Button>
        <Button disabled={disabled} onClick={onCancel} type="button" variant="secondary">Cancel</Button>
      </div>
    </form>
  )
}

function MemberProfile({
  member,
  loading,
  error,
  branches,
  departments,
  departmentsError,
  branchRequired,
  canEdit,
  canAssignBranch,
  disabled,
  editing,
  availableBranches,
  selectedBranchToAdd,
  onSelectBranchToAdd,
  onStartEdit,
  onCancelEdit,
  onSubmitEdit,
  onClose,
  onAssignBranch,
  onRemoveBranch,
}: {
  member?: MemberRecord
  loading: boolean
  error: unknown
  branches: { branch_id: string; name: string; status: string }[]
  departments: { department_id: string; name: string; status: string }[]
  departmentsError: unknown
  branchRequired: boolean
  canEdit: boolean
  canAssignBranch: boolean
  disabled: boolean
  editing: boolean
  availableBranches: { branch_id: string; name: string; status: string }[]
  selectedBranchToAdd: string
  onSelectBranchToAdd: (branchId: string) => void
  onStartEdit: () => void
  onCancelEdit: () => void
  onSubmitEdit: (values: MemberFormValues) => void
  onClose: () => void
  onAssignBranch: (branchId: string) => void
  onRemoveBranch: (branchId: string) => void
}) {
  return (
    <section aria-label="Member profile" className="card card--padded members-profile">
      <div className="members-profile__heading">
        <div>
          <p className="members-eyebrow"><UserRound aria-hidden="true" size={15} /> Member profile</p>
          <h2>{member ? memberName(member) : 'Member details'}</h2>
        </div>
        <div className="members-actions">
          {member && canEdit && !editing ? (
            <Button disabled={disabled} onClick={onStartEdit} type="button" variant="secondary">Edit profile</Button>
          ) : null}
          <button className="button button--ghost button--small" onClick={onClose} type="button">Close</button>
        </div>
      </div>
      {loading ? <LoadingIndicator label="Loading member profile" /> : null}
      {error ? <ErrorState message={getErrorMessage(error)} /> : null}
      {!loading && !error && member && editing ? (
        <MemberForm
          member={member}
          branches={branches}
          departments={departments}
          departmentsError={departmentsError}
          branchRequired={branchRequired}
          disabled={disabled}
          onCancel={onCancelEdit}
          onSubmit={onSubmitEdit}
        />
      ) : null}
      {!loading && !error && member && !editing ? (
        <div className="members-profile__body">
          <div className="members-profile__identity">
            <div aria-hidden="true" className="members-avatar members-avatar--large">{memberInitials(member)}</div>
            <div><strong>{memberName(member)}</strong><p>{member.email || member.phone || 'Member profile'}</p></div>
            <Badge tone={memberStatusTone(member.status)}>{member.status}</Badge>
          </div>
          <div className="members-contact-actions" aria-label="Contact member">
            {member.phone ? <a className="members-contact-action members-contact-action--whatsapp" href={whatsAppLink(member)} rel="noreferrer" target="_blank"><MessageCircle size={17} aria-hidden="true" /> WhatsApp</a> : null}
            {member.phone ? <a className="members-contact-action" href={smsLink(member)}><Phone size={17} aria-hidden="true" /> SMS</a> : null}
            {member.email ? <a className="members-contact-action" href={emailLink(member)}><Mail size={17} aria-hidden="true" /> Email</a> : null}
            {!member.phone && !member.email ? <p className="members-muted">No phone number or email is available for messaging.</p> : null}
          </div>
          <div className="members-profile__grid">
            <ProfileItem label="Email" value={member.email} />
            <ProfileItem label="Phone" value={member.phone} />
            <ProfileItem label="Date of birth" value={member.date_of_birth} />
            <ProfileItem label="Gender" value={member.gender} />
            <ProfileItem label="Address" value={member.address} />
            <ProfileItem label="Joined" value={member.joined_at ?? member.created_at} />
            <ProfileItem label="Login account" value={member.user_id ? 'Linked' : 'No login account linked'} />
            <div className="members-profile__item">
              <span>Membership status</span>
              <Badge tone={memberStatusTone(member.status)}>{member.status}</Badge>
            </div>
          </div>
          <section className="members-profile__section">
            <div className="members-form__heading">
              <div><h3>Branches</h3><p>Current active branch associations returned by the API.</p></div>
            </div>
            {member.branches?.length ? (
              <ul className="members-association-list">
                {member.branches.map((membership) => (
                  <li key={membership.branch_id}>
                    <span>
                      <strong>{membership.branch_name}</strong>
                      {isPrimaryMembership(membership.is_primary) ? <small>Primary branch</small> : null}
                    </span>
                    {canAssignBranch ? (
                      <Button
                        disabled={disabled}
                        onClick={() => onRemoveBranch(membership.branch_id)}
                        type="button"
                        variant="ghost"
                      >
                        Remove
                      </Button>
                    ) : null}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="members-muted">No active branch associations were returned.</p>
            )}
            {canAssignBranch ? (
              <div className="members-association-action">
                <select
                  aria-label="Branch to add"
                  className="form-control__input"
                  onChange={(event) => onSelectBranchToAdd(event.target.value)}
                  value={selectedBranchToAdd}
                >
                  <option value="">Select a branch</option>
                  {availableBranches.map((branch) => (
                    <option key={branch.branch_id} value={branch.branch_id}>{branch.name}</option>
                  ))}
                </select>
                <Button
                  disabled={disabled || !selectedBranchToAdd}
                  onClick={() => onAssignBranch(selectedBranchToAdd)}
                  type="button"
                  variant="secondary"
                >
                  Add branch
                </Button>
              </div>
            ) : null}
          </section>
          <section className="members-profile__section">
            <div className="members-form__heading">
              <div><h3>Departments</h3><p>Department memberships associated with this member.</p></div>
            </div>
            {departmentsError ? (
              <p className="members-muted">Department records are currently unavailable.</p>
            ) : member.departments?.length ? (
              <ul className="members-association-list">
                {member.departments.map((department) => (
                  <li key={department.department_id}>
                    <span><strong>{department.name}</strong>{department.role ? <small>{department.role}</small> : null}</span>
                    {canEdit ? (
                      <Button disabled={disabled} onClick={onStartEdit} type="button" variant="ghost">Change</Button>
                    ) : null}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="members-muted">
                {departments.length ? 'No department association.' : 'No departments are available.'}
              </p>
            )}
          </section>
        </div>
      ) : null}
    </section>
  )
}

function ProfileItem({ label, value }: { label: string; value: unknown }) {
  return (
    <div className="members-profile__item">
      <span>{label}</span>
      <strong>{display(value)}</strong>
    </div>
  )
}
