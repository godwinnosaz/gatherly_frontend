import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo, useState, type FormEvent } from 'react'
import { useTenantAuth } from '../../shared/auth/AuthProviders'
import { Button } from '../../shared/components/Button'
import { ErrorState, LoadingIndicator } from '../../shared/components/Feedback'
import { Input, Select } from '../../shared/components/FormControls'
import { PageHeader } from '../../shared/components/PageHeader'
import { getBranches, getRegions } from '../organization-structure/organization-structure-api'
import {
  createTenantRole,
  getTenantRoleAssignments,
  getTenantRoleCatalog,
  inviteTenantRole,
  revokeTenantRole,
  updateTenantRolePermissions,
  type TenantPermission,
} from './roles-api'

function groupPermissions(permissions: TenantPermission[]) {
  return permissions.reduce<Record<string, TenantPermission[]>>((groups, permission) => {
    const resource = permission.resource || 'Other'
    groups[resource] = [...(groups[resource] ?? []), permission]
    return groups
  }, {})
}

function PermissionPicker({
  permissions,
  selected,
  onChange,
  disabled = false,
}: {
  permissions: TenantPermission[]
  selected: string[]
  onChange: (next: string[]) => void
  disabled?: boolean
}) {
  const groups = useMemo(() => groupPermissions(permissions), [permissions])
  function toggle(key: string, checked: boolean) {
    onChange(checked ? [...new Set([...selected, key])] : selected.filter((item) => item !== key))
  }

  return (
    <div className="roles-permission-groups">
      {Object.entries(groups).map(([resource, items]) => (
        <fieldset className="roles-permission-group" key={resource}>
          <legend>{resource.replaceAll('_', ' ')}</legend>
          {items.map((permission) => (
            <label className="roles-permission-option" key={permission.permission_key}>
              <input
                checked={selected.includes(permission.permission_key)}
                disabled={disabled}
                onChange={(event) => toggle(permission.permission_key, event.target.checked)}
                type="checkbox"
              />
              <span>
                <strong>{permission.permission_key}</strong>
                <small>{permission.description}</small>
              </span>
            </label>
          ))}
        </fieldset>
      ))}
    </div>
  )
}

export function RolesManagementPage() {
  const { user } = useTenantAuth()
  const queryClient = useQueryClient()
  const canManageRoles = user?.role === 'super_admin' &&
    Array.isArray(user.permissions) && user.permissions.includes('roles.manage')

  const catalogQuery = useQuery({
    queryKey: ['tenant-role-catalog'],
    queryFn: getTenantRoleCatalog,
    enabled: canManageRoles,
    retry: false,
  })
  const assignmentsQuery = useQuery({
    queryKey: ['tenant-role-assignments'],
    queryFn: getTenantRoleAssignments,
    enabled: canManageRoles,
    retry: false,
  })
  const branchesQuery = useQuery({
    queryKey: ['organization-structure', 'branches', 'all'],
    queryFn: () => getBranches(),
    enabled: canManageRoles,
    retry: false,
  })
  const regionsQuery = useQuery({
    queryKey: ['organization-structure', 'regions'],
    queryFn: getRegions,
    enabled: canManageRoles,
    retry: false,
  })

  const roles = catalogQuery.data?.roles ?? []
  const permissions = catalogQuery.data?.permissions ?? []
  const assignments = assignmentsQuery.data ?? []
  const [selectedRoleId, setSelectedRoleId] = useState('')
  const selectedRole = roles.find((role) => String(role.role_id) === selectedRoleId) ?? roles[0]
  const [permissionDraftOverride, setPermissionDraftOverride] = useState<string[] | null>(null)
  const permissionDraft = permissionDraftOverride ?? selectedRole?.permissions ?? []
  const [createName, setCreateName] = useState('')
  const [createDescription, setCreateDescription] = useState('')
  const [createDashboard, setCreateDashboard] = useState('general')
  const [createPermissions, setCreatePermissions] = useState<string[]>([])
  const [inviteEmail, setInviteEmail] = useState('')
  const [inviteFirstName, setInviteFirstName] = useState('')
  const [inviteRoleId, setInviteRoleId] = useState('')
  const [inviteScopeType, setInviteScopeType] = useState<'tenant' | 'branch' | 'region'>('tenant')
  const [inviteScopeId, setInviteScopeId] = useState('')
  const [pageError, setPageError] = useState<string | null>(null)
  const [pageSuccess, setPageSuccess] = useState<string | null>(null)

  const defaultInviteRole = roles.find((role) => role.role_key === 'member') ?? roles.find((role) => role.role_key !== 'super_admin') ?? roles[0]
  const effectiveInviteRoleId = inviteRoleId || (defaultInviteRole ? String(defaultInviteRole.role_id) : '')

  const refresh = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['tenant-role-catalog'] }),
      queryClient.invalidateQueries({ queryKey: ['tenant-role-assignments'] }),
    ])
  }

  const createMutation = useMutation({
    mutationFn: createTenantRole,
    onSuccess: async () => {
      setCreateName('')
      setCreateDescription('')
      setCreateDashboard('general')
      setCreatePermissions([])
      setPageSuccess('The role was created.')
      setPageError(null)
      await refresh()
    },
    onError: (error) => setPageError(error instanceof Error ? error.message : 'The role could not be created.'),
  })

  const permissionsMutation = useMutation({
    mutationFn: () => updateTenantRolePermissions(selectedRole?.role_id ?? 0, permissionDraft),
    onSuccess: async () => {
      setPageSuccess('Role permissions were saved.')
      setPageError(null)
      await refresh()
    },
    onError: (error) => setPageError(error instanceof Error ? error.message : 'Role permissions could not be saved.'),
  })

  const inviteMutation = useMutation({
    mutationFn: () => inviteTenantRole({
      email: inviteEmail.trim(),
      first_name: inviteFirstName.trim() || undefined,
      role_id: Number(effectiveInviteRoleId),
      scope_type: inviteScopeType,
      scope_id: inviteScopeType === 'tenant' ? '' : inviteScopeId,
    }),
    onSuccess: async (result) => {
      const emailSent = result.email_sent === true
      setPageSuccess(emailSent
        ? 'The invitation was created and the email was sent.'
        : 'The role was assigned or the invitation was created. Check the response if email delivery is not configured.')
      setInviteEmail('')
      setInviteFirstName('')
      setInviteScopeId('')
      setPageError(null)
      await refresh()
    },
    onError: (error) => setPageError(error instanceof Error ? error.message : 'The role could not be assigned or invited.'),
  })

  const revokeMutation = useMutation({
    mutationFn: ({ userId, assignmentId }: { userId: string; assignmentId: number }) =>
      revokeTenantRole(userId, assignmentId),
    onSuccess: async () => {
      setPageSuccess('The role assignment was revoked.')
      setPageError(null)
      await refresh()
    },
    onError: (error) => setPageError(error instanceof Error ? error.message : 'The role assignment could not be revoked.'),
  })

  function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (createName.trim().length < 2) {
      setPageError('Enter a role name with at least two characters.')
      return
    }
    createMutation.mutate({
      name: createName.trim(),
      description: createDescription.trim(),
      dashboard_key: createDashboard,
      permissions: createPermissions,
    })
  }

  function handleInvite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(inviteEmail.trim())) {
      setPageError('Enter a valid email address.')
      return
    }
    if (inviteScopeType !== 'tenant' && !inviteScopeId) {
      setPageError('Choose the branch or region for this role assignment.')
      return
    }
    inviteMutation.mutate()
  }

  if (!canManageRoles) {
    return <ErrorState title="Access restricted" message="Only your church's Super Admin can manage roles and permissions." />
  }
  if (catalogQuery.isLoading || assignmentsQuery.isLoading) {
    return <LoadingIndicator label="Loading roles and permissions" />
  }
  if (catalogQuery.isError) {
    return <ErrorState title="Unable to load roles" message={catalogQuery.error instanceof Error ? catalogQuery.error.message : 'The role catalogue could not be loaded.'} />
  }
  if (assignmentsQuery.isError) {
    return <ErrorState title="Unable to load role assignments" message={assignmentsQuery.error instanceof Error ? assignmentsQuery.error.message : 'Role assignments could not be loaded.'} />
  }

  return (
    <div className="roles-page">
      <PageHeader
        title="Roles and permissions"
        description="Create church roles, control what each role can do, and assign people to an organization, branch, or region."
      />
      {pageError ? <p className="form-control__error" role="alert">{pageError}</p> : null}
      {pageSuccess ? <p className="form-control__success" role="status">{pageSuccess}</p> : null}

      <section className="card card--padded roles-section" aria-label="Current organization roles">
        <div className="roles-section__heading">
          <div><h2>Organization roles</h2><p>System templates and custom roles for this church.</p></div>
        </div>
        <div className="roles-card-grid">
          {roles.map((role) => (
            <button
              aria-pressed={String(role.role_id) === String(selectedRole?.role_id)}
              className={String(role.role_id) === String(selectedRole?.role_id) ? 'roles-summary-card is-selected' : 'roles-summary-card'}
              key={role.role_id}
              onClick={() => {
                setSelectedRoleId(String(role.role_id))
                setPermissionDraftOverride(null)
              }}
              type="button"
            >
              <strong>{role.name}</strong>
              <span>{role.role_key}</span>
              <small>{role.assigned_users} active assignments · {role.dashboard_key} dashboard</small>
            </button>
          ))}
        </div>
      </section>

      <div className="roles-management-grid">
        <section className="card card--padded roles-section" aria-label="Configure role permissions">
          <h2>Configure permissions</h2>
          {selectedRole ? (
            <>
              <div className="roles-selected-heading">
                <strong>{selectedRole.name}</strong>
                <span>{selectedRole.is_system ? 'System template' : 'Custom role'}</span>
              </div>
              <PermissionPicker
                permissions={permissions}
                selected={permissionDraft}
                onChange={setPermissionDraftOverride}
                disabled={selectedRole.role_key === 'super_admin'}
              />
              {selectedRole.role_key === 'super_admin' ? (
                <p className="settings-note">The Super Admin permission bundle is reserved and cannot be edited.</p>
              ) : (
                <div className="settings-actions">
                  <Button disabled={permissionsMutation.isPending || !selectedRole} onClick={() => permissionsMutation.mutate()} type="button">
                    {permissionsMutation.isPending ? 'Saving…' : 'Save permissions'}
                  </Button>
                </div>
              )}
            </>
          ) : <p className="settings-note">No role is available.</p>}
        </section>

        <section className="card card--padded roles-section" aria-label="Create a custom role">
          <h2>Create a custom role</h2>
          <form onSubmit={handleCreate}>
            <div className="settings-form-grid">
              <Input id="role-create-name" label="Role name" onChange={(event) => setCreateName(event.target.value)} value={createName} />
              <Input id="role-create-description" label="Description" onChange={(event) => setCreateDescription(event.target.value)} value={createDescription} />
              <Select id="role-create-dashboard" label="Dashboard template" onChange={(event) => setCreateDashboard(event.target.value)} value={createDashboard}>
                <option value="general">General</option><option value="admin">Administration</option><option value="pastoral">Pastoral</option><option value="leadership">Leadership</option><option value="administration">Secretary / administration</option><option value="finance">Finance</option><option value="department">Department</option><option value="member">Member</option><option value="network">Network</option>
              </Select>
            </div>
            <h3>Initial permissions</h3>
            <PermissionPicker permissions={permissions} selected={createPermissions} onChange={setCreatePermissions} />
            <div className="settings-actions">
              <Button disabled={createMutation.isPending} type="submit">
                {createMutation.isPending ? 'Creating…' : 'Create role'}
              </Button>
            </div>
          </form>
        </section>
      </div>

      <section className="card card--padded roles-section" aria-label="Invite or assign a role">
        <h2>Invite or assign a role</h2>
        <p className="settings-note">If the email already belongs to a user in this church, Gatherly assigns the role directly. Otherwise, it creates an invitation.</p>
        <form onSubmit={handleInvite}>
          <div className="settings-form-grid">
            <Input id="role-invite-email" label="Email address" onChange={(event) => setInviteEmail(event.target.value)} type="email" value={inviteEmail} />
            <Input id="role-invite-first-name" label="First name (optional)" onChange={(event) => setInviteFirstName(event.target.value)} value={inviteFirstName} />
            <Select id="role-invite-role" label="Role" onChange={(event) => setInviteRoleId(event.target.value)} value={effectiveInviteRoleId}>
              {roles.filter((role) => role.is_active).map((role) => <option key={role.role_id} value={role.role_id}>{role.name}</option>)}
            </Select>
            <Select id="role-invite-scope" label="Access scope" onChange={(event) => { setInviteScopeType(event.target.value as 'tenant' | 'branch' | 'region'); setInviteScopeId('') }} value={inviteScopeType}>
              <option value="tenant">All branches (organization-wide)</option>
              <option value="branch">One branch</option>
              <option value="region">One region</option>
            </Select>
            {inviteScopeType === 'branch' ? (
              <Select id="role-invite-branch" label="Branch" onChange={(event) => setInviteScopeId(event.target.value)} value={inviteScopeId}>
                <option value="">Select a branch</option>
                {(branchesQuery.data ?? []).map((branch) => <option key={branch.branch_id} value={branch.branch_id}>{branch.name}</option>)}
              </Select>
            ) : null}
            {inviteScopeType === 'region' ? (
              <Select id="role-invite-region" label="Region" onChange={(event) => setInviteScopeId(event.target.value)} value={inviteScopeId}>
                <option value="">Select a region</option>
                {(regionsQuery.data ?? []).map((region) => <option key={region.region_id} value={region.region_id}>{region.name}</option>)}
              </Select>
            ) : null}
          </div>
          <div className="settings-actions">
            <Button disabled={inviteMutation.isPending} type="submit">
              {inviteMutation.isPending ? 'Processing…' : 'Assign or invite'}
            </Button>
          </div>
        </form>
      </section>

      <section className="card card--padded roles-section" aria-label="Active role assignments">
        <h2>Active role assignments</h2>
        {assignments.length === 0 ? <p className="settings-note">No active assignments are available.</p> : (
          <div className="roles-assignment-list">
            {assignments.map((assignment) => (
              <div className="roles-assignment-row" key={assignment.assignment_id}>
                <div>
                  <strong>{assignment.user_name || assignment.email}</strong>
                  <span>{assignment.email} · {assignment.role_name} · {assignment.scope_name || assignment.scope_type}</span>
                </div>
                <Button
                  disabled={revokeMutation.isPending || assignment.role_key === 'super_admin' && assignments.filter((item) => item.role_key === 'super_admin').length <= 1}
                  onClick={() => revokeMutation.mutate({ userId: assignment.user_id, assignmentId: assignment.assignment_id })}
                  type="button"
                  variant="secondary"
                >
                  Revoke
                </Button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
