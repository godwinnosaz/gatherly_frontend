import { useQuery } from '@tanstack/react-query'
import { Activity, Database, Server, ShieldCheck } from 'lucide-react'
import { Badge } from '../../shared/components/Badge'
import { Button } from '../../shared/components/Button'
import { ErrorState, LoadingIndicator } from '../../shared/components/Feedback'
import { PageHeader } from '../../shared/components/PageHeader'
import { getPlatformDiagnostics, hasPlatformPermission } from './platform-admin-api'
import { usePlatformProfile } from './use-platform-profile'

function tone(status: string): 'brand' | 'warning' | 'danger' {
  return status === 'healthy' ? 'brand' : status === 'degraded' ? 'warning' : 'danger'
}

export function PlatformDiagnosticsPage() {
  const profile = usePlatformProfile()
  const canRead = profile.data ? hasPlatformPermission(profile.data, 'platform.diagnostics.read') : false
  const query = useQuery({
    queryKey: ['platform-diagnostics', profile.data?.platform_user_id],
    queryFn: getPlatformDiagnostics,
    enabled: canRead,
    retry: false,
    refetchOnMount: 'always',
  })
  if (profile.isPending || profile.isFetching) return <LoadingIndicator label="Verifying platform access" />
  if (!profile.data || profile.isError) return <ErrorState title="Unable to verify platform access" message="Please sign in again." />
  if (!canRead) return <ErrorState title="Platform permission required" message="This account does not have platform.diagnostics.read." />
  if (query.isPending) return <LoadingIndicator label="Running safe platform health checks" />
  if (query.isError || !query.data) return <ErrorState title="Diagnostics unavailable" message={query.error instanceof Error ? query.error.message : 'The platform health checks could not be completed.'} />

  const data = query.data
  const checks = [
    { key: 'api', label: 'API availability', icon: <Server size={19} />, check: data.checks.api },
    { key: 'database', label: 'Database connectivity', icon: <Database size={19} />, check: data.checks.database },
    { key: 'schema', label: 'Database schema', icon: <ShieldCheck size={19} />, check: data.checks.schema },
    { key: 'runtime', label: 'Application runtime', icon: <Activity size={19} />, check: data.checks.runtime },
  ]
  return (
    <div className="platform-admin-page">
      <PageHeader title="System health & diagnostics" description="Safe operational checks for the authenticated Gatherly API and its database schema." />
      <section className="platform-diagnostics-summary card card--padded">
        <div><span className="platform-eyebrow">OVERALL PLATFORM STATUS</span><h2>{data.overall_status === 'healthy' ? 'All checks operational' : 'Attention required'}</h2><p>Last checked {new Date(data.generated_at).toLocaleString()}</p></div>
        <Badge tone={tone(data.overall_status)}>{data.overall_status}</Badge>
      </section>
      <section className="platform-diagnostics-grid">
        {checks.map(({ key, label, icon, check }) => <article className="card card--padded" key={key}>
          <div className="platform-section-heading"><div className="platform-diagnostic-title">{icon}<h2>{label}</h2></div><Badge tone={tone(check.status)}>{check.status}</Badge></div>
          {check.detail ? <p className="settings-note">{check.detail}</p> : null}
          {key === 'runtime' ? <dl className="settings-detail-list"><div><dt>PHP version</dt><dd>{check.php_version}</dd></div><div><dt>Environment</dt><dd>{check.environment}</dd></div><div><dt>Timezone</dt><dd>{check.timezone}</dd></div></dl> : null}
          {key === 'schema' && check.tables ? <div className="platform-schema-list">{Object.entries(check.tables).map(([table, healthy]) => <div key={table}><span>{table}</span><Badge tone={healthy ? 'brand' : 'warning'}>{healthy ? 'Present' : 'Missing'}</Badge></div>)}</div> : null}
        </article>)}
      </section>
      <div className="settings-actions"><Button variant="secondary" disabled={query.isFetching} onClick={() => void query.refetch()}>Run checks again</Button></div>
      <p className="settings-note">Diagnostics do not expose credentials, database hostnames, filesystem paths or secret configuration values. They do not replace infrastructure monitoring or provider-side health checks.</p>
    </div>
  )
}
