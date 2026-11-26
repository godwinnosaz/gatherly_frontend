import { Link } from 'react-router-dom'
import { Badge } from '../../shared/components/Badge'
import { ErrorState, LoadingIndicator } from '../../shared/components/Feedback'
import { PageHeader } from '../../shared/components/PageHeader'
import {
  effectivePlatformPermissions,
  hasPlatformPermission,
} from './platform-admin-api'
import { usePlatformProfile } from './use-platform-profile'

export function PlatformOverviewPage() {
  const profileQuery = usePlatformProfile()

  if (profileQuery.isPending || profileQuery.isFetching) {
    return <LoadingIndicator label="Verifying platform administrator" />
  }

  if (profileQuery.isError || !profileQuery.data) {
    return (
      <ErrorState
        title="Unable to verify platform access"
        message={profileQuery.error instanceof Error
          ? profileQuery.error.message
          : 'The platform profile could not be verified.'}
      />
    )
  }

  const profile = profileQuery.data
  const permissions = effectivePlatformPermissions(profile)
  const canReadAdmins = hasPlatformPermission(profile, 'platform.admins.read')
  const canManageAdmins = hasPlatformPermission(profile, 'platform.admins.manage')
  const canReadAudit = hasPlatformPermission(profile, 'platform.audit.read')
  const canManageEntitlements = hasPlatformPermission(profile, 'platform.entitlements.manage')

  return (
    <div className="platform-admin-page">
      <PageHeader
        title="Platform administration"
        description="Internal platform operations are separate from every organization workspace."
      />

      <div className="settings-grid">
        <section className="card card--padded" aria-label="Platform administrator profile">
          <h2>Signed-in platform administrator</h2>
          <dl className="settings-detail-list">
            <div>
              <dt>Name</dt>
              <dd>{`${profile.first_name} ${profile.last_name}`}</dd>
            </div>
            <div>
              <dt>Email</dt>
              <dd>{profile.email}</dd>
            </div>
            <div>
              <dt>Platform role</dt>
              <dd><Badge>{profile.role === 'platform_owner' ? 'Platform Owner' : 'Platform Administrator'}</Badge></dd>
            </div>
            <div>
              <dt>Account status</dt>
              <dd>{profile.status}</dd>
            </div>
          </dl>
        </section>

        <section className="card card--padded" aria-label="Available platform modules">
          <h2>Available platform modules</h2>
          <div className="settings-link-grid">
            {canReadAdmins || canManageAdmins ? <Link to="/platform/admins">Platform administrators</Link> : null}
            {canReadAudit ? <Link to="/platform/audit-logs">Administrative audit logs</Link> : null}
            {canManageEntitlements ? <Link to="/platform/entitlements">Enterprise entitlements</Link> : null}
            {!canReadAdmins && !canManageAdmins && !canReadAudit && !canManageEntitlements ? (
              <p className="settings-note">No additional platform modules are available to this account.</p>
            ) : null}
          </div>
        </section>

        <section className="card card--padded" aria-label="Effective platform permissions">
          <h2>Effective permissions</h2>
          {permissions.length ? (
            <ul className="settings-list">
              {permissions.map((permission) => <li key={permission}><span>{permission}</span></li>)}
            </ul>
          ) : (
            <p className="settings-note">No granular platform permissions are currently assigned.</p>
          )}
        </section>

        <section className="card card--padded" aria-label="Platform capability limits">
          <h2>Backend-supported scope</h2>
          <p className="settings-note">
            The inspected API provides platform administrator and permission management, audit-log reads, and a narrowly scoped enterprise-entitlement action. It does not expose a platform-wide organization directory, tenant search or status controls, subscription reporting, overview statistics, diagnostics, or editable system configuration. Permission names without corresponding controller actions are not treated as capabilities.
          </p>
          <p className="settings-note">
            Organization workspaces remain tenant-scoped. Platform pages use the separate platform token and every platform API action is independently authorized by the backend.
          </p>
        </section>
      </div>
    </div>
  )
}
