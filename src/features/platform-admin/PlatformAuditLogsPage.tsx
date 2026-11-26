import { useQuery } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { Badge } from '../../shared/components/Badge'
import { Button } from '../../shared/components/Button'
import { EmptyState, ErrorState, LoadingIndicator } from '../../shared/components/Feedback'
import { Input, Select } from '../../shared/components/FormControls'
import { PageHeader } from '../../shared/components/PageHeader'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../../shared/components/Table'
import {
  PLATFORM_PAGE_SIZE,
  getPlatformAuditLogs,
  hasPlatformPermission,
  platformAuditQueryKey,
  type PlatformAuditFilters,
} from './platform-admin-api'
import { usePlatformProfile } from './use-platform-profile'

const emptyFilters: PlatformAuditFilters = {
  actor_id: '',
  action: '',
  target_tenant_id: '',
  outcome: '',
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'The platform audit log could not be loaded.'
}

export function PlatformAuditLogsPage() {
  const profileQuery = usePlatformProfile()
  const [offset, setOffset] = useState(0)
  const [draftFilters, setDraftFilters] = useState<PlatformAuditFilters>(emptyFilters)
  const [filters, setFilters] = useState<PlatformAuditFilters>(emptyFilters)

  const profile = profileQuery.data
  const actorId = profile?.platform_user_id ?? 'unresolved-session'
  const canReadAudit = profile ? hasPlatformPermission(profile, 'platform.audit.read') : false
  const auditQuery = useQuery({
    queryKey: [...platformAuditQueryKey(actorId), offset, PLATFORM_PAGE_SIZE, filters],
    queryFn: () => getPlatformAuditLogs({ limit: PLATFORM_PAGE_SIZE, offset, filters }),
    enabled: canReadAudit,
    retry: false,
    refetchOnMount: 'always',
  })

  if (profileQuery.isPending || profileQuery.isFetching) {
    return <LoadingIndicator label="Verifying platform administrator" />
  }

  if (profileQuery.isError || !profile) {
    return (
      <ErrorState
        title="Unable to verify platform access"
        message={errorMessage(profileQuery.error)}
      />
    )
  }

  if (!canReadAudit) {
    return (
      <ErrorState
        title="Platform permission required"
        message="This account does not have platform.audit.read."
      />
    )
  }

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFilters({
      actor_id: draftFilters.actor_id.trim(),
      action: draftFilters.action.trim(),
      target_tenant_id: draftFilters.target_tenant_id.trim(),
      outcome: draftFilters.outcome,
    })
    setOffset(0)
  }

  function resetFilters() {
    setDraftFilters(emptyFilters)
    setFilters(emptyFilters)
    setOffset(0)
  }

  return (
    <div className="platform-admin-page">
      <PageHeader
        title="Platform audit logs"
        description="Read-only administrative activity returned by the platform audit service."
      />

      <section className="card card--padded" aria-label="Filter platform audit logs">
        <h2>Filters</h2>
        <form onSubmit={applyFilters}>
          <div className="settings-form-grid">
            <Input
              id="platform-audit-actor"
              label="Actor ID"
              onChange={(event) => setDraftFilters((current) => ({ ...current, actor_id: event.target.value }))}
              value={draftFilters.actor_id}
            />
            <Input
              id="platform-audit-action"
              label="Action"
              onChange={(event) => setDraftFilters((current) => ({ ...current, action: event.target.value }))}
              value={draftFilters.action}
            />
            <Input
              id="platform-audit-tenant"
              label="Target tenant ID"
              onChange={(event) => setDraftFilters((current) => ({ ...current, target_tenant_id: event.target.value }))}
              value={draftFilters.target_tenant_id}
            />
            <Select
              id="platform-audit-outcome"
              label="Outcome"
              onChange={(event) => setDraftFilters((current) => ({
                ...current,
                outcome: event.target.value as PlatformAuditFilters['outcome'],
              }))}
              value={draftFilters.outcome}
            >
              <option value="">All outcomes</option>
              <option value="success">Success</option>
              <option value="denied">Denied</option>
              <option value="failed">Failed</option>
            </Select>
          </div>
          <div className="settings-actions">
            <Button type="submit">Apply filters</Button>
            <Button onClick={resetFilters} type="button" variant="secondary">Reset</Button>
          </div>
        </form>
      </section>

      <section className="card card--padded" aria-label="Platform audit log records">
        <h2>Administrative activity</h2>
        {auditQuery.isError ? (
          <ErrorState
            title="Unable to load platform audit logs"
            message={errorMessage(auditQuery.error)}
          />
        ) : auditQuery.isPending || auditQuery.isFetching ? (
          <LoadingIndicator label="Loading platform audit logs" />
        ) : auditQuery.data?.length ? (
          <>
            <Table>
              <TableHead>
                <TableRow>
                  <TableHeader>Timestamp</TableHeader>
                  <TableHeader>Actor</TableHeader>
                  <TableHeader>Action</TableHeader>
                  <TableHeader>Resource</TableHeader>
                  <TableHeader>Target tenant</TableHeader>
                  <TableHeader>Outcome</TableHeader>
                </TableRow>
              </TableHead>
              <TableBody>
                {auditQuery.data.map((record) => (
                  <TableRow key={record.audit_id}>
                    <TableCell><time>{record.created_at}</time></TableCell>
                    <TableCell>{record.actor_id} ({record.actor_role})</TableCell>
                    <TableCell>{record.action}</TableCell>
                    <TableCell>
                      {record.resource_type}
                      {record.resource_id ? ` / ${record.resource_id}` : ''}
                    </TableCell>
                    <TableCell>{record.target_tenant_id ?? '—'}</TableCell>
                    <TableCell>
                      <Badge tone={record.outcome === 'success' ? 'brand' : record.outcome === 'denied' ? 'danger' : 'warning'}>
                        {record.outcome}
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <div className="settings-actions">
              <Button
                disabled={offset === 0 || auditQuery.isFetching}
                onClick={() => setOffset((current) => Math.max(0, current - PLATFORM_PAGE_SIZE))}
                variant="secondary"
              >
                Previous
              </Button>
              <span>Showing records from {offset + 1} to {offset + (auditQuery.data?.length ?? 0)}</span>
              <Button
                disabled={(auditQuery.data?.length ?? 0) < PLATFORM_PAGE_SIZE || auditQuery.isFetching}
                onClick={() => setOffset((current) => current + PLATFORM_PAGE_SIZE)}
                variant="secondary"
              >
                Next
              </Button>
            </div>
            <p className="settings-note">The API returns offset-based pages without a total count. IP address, user-agent, and event details are not displayed.</p>
          </>
        ) : (
          <EmptyState
            title="No audit records found"
            description="No platform audit records matched this page and its current filters."
          />
        )}
      </section>
    </div>
  )
}
