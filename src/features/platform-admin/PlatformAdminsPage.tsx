import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { Button } from '../../shared/components/Button'
import { EmptyState, ErrorState, LoadingIndicator } from '../../shared/components/Feedback'
import { Input, Select } from '../../shared/components/FormControls'
import { PageHeader } from '../../shared/components/PageHeader'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../../shared/components/Table'
import {
  PLATFORM_PAGE_SIZE,
  PLATFORM_PERMISSION_CATALOG,
  createPlatformAdmin,
  effectivePlatformPermissions,
  getPlatformAdmins,
  grantPlatformPermission,
  hasPlatformPermission,
  isPlatformPermission,
  platformAdminsQueryKey,
  revokePlatformPermission,
  type PlatformAdminInput,
  type PlatformPermission,
  type PlatformRole,
} from './platform-admin-api'
import { usePlatformProfile } from './use-platform-profile'

const initialAdminForm: PlatformAdminInput = {
  email: '',
  password: '',
  first_name: '',
  last_name: '',
  role: 'platform_admin',
}

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback
}

export function PlatformAdminsPage() {
  const queryClient = useQueryClient()
  const profileQuery = usePlatformProfile()
  const [offset, setOffset] = useState(0)
  const [adminForm, setAdminForm] = useState<PlatformAdminInput>(initialAdminForm)
  const [formError, setFormError] = useState<string | null>(null)
  const [createdMessage, setCreatedMessage] = useState<string | null>(null)
  const [createConfirmation, setCreateConfirmation] = useState<PlatformAdminInput | null>(null)
  const [selectedTargetId, setSelectedTargetId] = useState('')
  const [selectedGrantPermission, setSelectedGrantPermission] = useState('')
  const [selectedRevokePermission, setSelectedRevokePermission] = useState('')
  const [permissionMessage, setPermissionMessage] = useState<string | null>(null)
  const [permissionConfirmation, setPermissionConfirmation] = useState<{
    action: 'grant' | 'revoke'
    targetUserId: string
    permission: PlatformPermission
  } | null>(null)

  const profile = profileQuery.data
  const actorId = profile?.platform_user_id ?? 'unresolved-session'
  const canRead = profile ? hasPlatformPermission(profile, 'platform.admins.read') : false
  const canManage = profile ? hasPlatformPermission(profile, 'platform.admins.manage') : false
  const adminsQuery = useQuery({
    queryKey: [...platformAdminsQueryKey(actorId), offset, PLATFORM_PAGE_SIZE],
    queryFn: () => getPlatformAdmins({ limit: PLATFORM_PAGE_SIZE, offset }),
    enabled: canRead,
    retry: false,
    refetchOnMount: 'always',
  })

  const createMutation = useMutation({
    mutationFn: createPlatformAdmin,
    onSuccess: async (created) => {
      setCreatedMessage(`Platform account created for ${created.email}.`)
      setAdminForm(initialAdminForm)
      setFormError(null)
      setCreateConfirmation(null)
      await queryClient.invalidateQueries({ queryKey: platformAdminsQueryKey(actorId) })
    },
  })

  const permissionMutation = useMutation({
    mutationFn: ({
      action,
      targetUserId,
      permission,
    }: {
      action: 'grant' | 'revoke'
      targetUserId: string
      permission: PlatformPermission
    }) => action === 'grant'
      ? grantPlatformPermission(targetUserId, permission)
      : revokePlatformPermission(targetUserId, permission),
    onSuccess: async (_, variables) => {
      setPermissionMessage(
        `${variables.permission} ${variables.action === 'grant' ? 'granted to' : 'revoked from'} ${variables.targetUserId}.`,
      )
      setPermissionConfirmation(null)
      await queryClient.invalidateQueries({ queryKey: platformAdminsQueryKey(actorId) })
    },
  })

  if (profileQuery.isPending || profileQuery.isFetching) {
    return <LoadingIndicator label="Verifying platform administrator" />
  }

  if (profileQuery.isError || !profile) {
    return (
      <ErrorState
        title="Unable to verify platform access"
        message={errorMessage(profileQuery.error, 'The platform profile could not be verified.')}
      />
    )
  }

  if (!canRead && !canManage) {
    return (
      <ErrorState
        title="Platform permission required"
        message="This account does not have platform.admins.read or platform.admins.manage."
      />
    )
  }

  const grantablePermissions = profile.role === 'platform_owner'
    ? [...PLATFORM_PERMISSION_CATALOG]
    : effectivePlatformPermissions(profile)
  const targets = (adminsQuery.data ?? []).filter(
    (admin) => admin.role === 'platform_admin' && admin.platform_user_id !== profile.platform_user_id,
  )
  const targetId = targets.some((admin) => admin.platform_user_id === selectedTargetId)
    ? selectedTargetId
    : targets[0]?.platform_user_id ?? ''
  const selectedTarget = targets.find((admin) => admin.platform_user_id === targetId)
  const grantPermission = isPlatformPermission(selectedGrantPermission)
    && grantablePermissions.includes(selectedGrantPermission)
    ? selectedGrantPermission
    : grantablePermissions[0] ?? ''
  const revocablePermissions = (selectedTarget?.permissions ?? []).filter(isPlatformPermission)
  const revokePermission = isPlatformPermission(selectedRevokePermission)
    && revocablePermissions.includes(selectedRevokePermission)
    ? selectedRevokePermission
    : revocablePermissions[0] ?? ''

  function updateAdminField<K extends keyof PlatformAdminInput>(
    field: K,
    value: PlatformAdminInput[K],
  ) {
    setAdminForm((current) => ({ ...current, [field]: value }))
    setFormError(null)
    setCreatedMessage(null)
    setCreateConfirmation(null)
  }

  function handleCreateAdmin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const email = adminForm.email.trim()
    const firstName = adminForm.first_name.trim()
    const lastName = adminForm.last_name.trim()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setFormError('Enter a valid email address.')
      return
    }
    if (!firstName || !lastName) {
      setFormError('Enter both a first and last name.')
      return
    }
    if (adminForm.password.length < 12) {
      setFormError('Platform passwords must contain at least 12 characters.')
      return
    }
    if (adminForm.role === 'platform_owner' && profile?.role !== 'platform_owner') {
      setFormError('Only a Platform Owner can provision another Platform Owner.')
      return
    }

    setCreateConfirmation({
      ...adminForm,
      email,
      first_name: firstName,
      last_name: lastName,
    })
  }

  function grantPermissionToTarget() {
    if (!targetId || !grantPermission) return
    setPermissionMessage(null)
    setPermissionConfirmation({
      action: 'grant',
      targetUserId: targetId,
      permission: grantPermission,
    })
  }

  function revokePermissionFromTarget() {
    if (!targetId || !revokePermission) return
    setPermissionMessage(null)
    setPermissionConfirmation({
      action: 'revoke',
      targetUserId: targetId,
      permission: revokePermission,
    })
  }

  function confirmCreateAdmin() {
    if (!createConfirmation || createMutation.isPending) return
    createMutation.mutate(createConfirmation)
  }

  function confirmPermissionChange() {
    if (!permissionConfirmation || permissionMutation.isPending) return
    permissionMutation.mutate(permissionConfirmation)
  }

  return (
    <div className="platform-admin-page">
      <PageHeader
        title="Platform administrators"
        description="Manage internal Gatherly platform accounts and granular platform permissions. This directory does not include organization users."
      />

      {canManage ? (
        <section className="card card--padded" aria-label="Create platform administrator">
          <h2>Create a platform account</h2>
          <p className="settings-note">
            The password is sent once to the API over the authenticated request and is never returned or displayed after creation.
          </p>
          <form onSubmit={handleCreateAdmin}>
            <div className="settings-form-grid">
              <Input
                autoComplete="email"
                id="platform-admin-email"
                label="Email"
                onChange={(event) => updateAdminField('email', event.target.value)}
                type="email"
                value={adminForm.email}
              />
              <Input
                autoComplete="given-name"
                id="platform-admin-first-name"
                label="First name"
                onChange={(event) => updateAdminField('first_name', event.target.value)}
                value={adminForm.first_name}
              />
              <Input
                autoComplete="family-name"
                id="platform-admin-last-name"
                label="Last name"
                onChange={(event) => updateAdminField('last_name', event.target.value)}
                value={adminForm.last_name}
              />
              <Input
                autoComplete="new-password"
                id="platform-admin-password"
                label="Initial password (12 characters minimum)"
                onChange={(event) => updateAdminField('password', event.target.value)}
                type="password"
                value={adminForm.password}
              />
              <Select
                id="platform-admin-role"
                label="Platform role"
                onChange={(event) => updateAdminField('role', event.target.value as PlatformRole)}
                value={adminForm.role}
              >
                <option value="platform_admin">Platform Administrator</option>
                {profile.role === 'platform_owner' ? <option value="platform_owner">Platform Owner</option> : null}
              </Select>
            </div>
            {formError ? <p className="form-control__error" role="alert">{formError}</p> : null}
            {createMutation.isError ? (
              <p className="form-control__error" role="alert">
                {errorMessage(createMutation.error, 'The platform account could not be created.')}
              </p>
            ) : null}
            {createdMessage ? <p className="form-control__success" role="status">{createdMessage}</p> : null}
            <div className="settings-actions">
              <Button disabled={createMutation.isPending} type="submit">
                Review platform account creation
              </Button>
            </div>
          </form>
          {createConfirmation ? (
            <div className="card card--padded" role="group" aria-label="Confirm platform account creation">
              <h3>Confirm platform account creation</h3>
              <p>
                Create {createConfirmation.role === 'platform_owner' ? 'a Platform Owner' : 'a Platform Administrator'} account for{' '}
                <strong>{createConfirmation.first_name} {createConfirmation.last_name}</strong> ({createConfirmation.email})?
                The password will not be shown here.
              </p>
              <div className="settings-actions">
                <Button disabled={createMutation.isPending} onClick={confirmCreateAdmin}>
                  {createMutation.isPending ? 'Creating account…' : 'Confirm account creation'}
                </Button>
                <Button
                  disabled={createMutation.isPending}
                  onClick={() => setCreateConfirmation(null)}
                  type="button"
                  variant="secondary"
                >
                  Cancel
                </Button>
              </div>
            </div>
          ) : null}
        </section>
      ) : null}

      {canRead ? (
        <section className="card card--padded" aria-label="Platform administrator directory">
          <h2>Platform account directory</h2>
          {adminsQuery.isError ? (
            <ErrorState
              title="Unable to load platform administrators"
              message={errorMessage(adminsQuery.error, 'The platform administrator list could not be loaded.')}
            />
          ) : adminsQuery.isPending || adminsQuery.isFetching ? (
            <LoadingIndicator label="Loading platform administrators" />
          ) : adminsQuery.data?.length ? (
            <>
              <Table>
                <TableHead>
                  <TableRow>
                    <TableHeader>Name</TableHeader>
                    <TableHeader>Email</TableHeader>
                    <TableHeader>Role</TableHeader>
                    <TableHeader>Status</TableHeader>
                    <TableHeader>Permissions</TableHeader>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {adminsQuery.data.map((admin) => (
                    <TableRow key={admin.platform_user_id}>
                      <TableCell>{`${admin.first_name} ${admin.last_name}`}</TableCell>
                      <TableCell>{admin.email}</TableCell>
                      <TableCell>{admin.role === 'platform_owner' ? 'Platform Owner' : 'Platform Administrator'}</TableCell>
                      <TableCell>{admin.status}</TableCell>
                      <TableCell>
                        {admin.role === 'platform_owner'
                          ? 'All recognized platform permissions'
                          : admin.permissions.length
                            ? admin.permissions.join(', ')
                            : 'None assigned'}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <div className="settings-actions">
                <Button
                  disabled={offset === 0 || adminsQuery.isFetching}
                  onClick={() => setOffset((current) => Math.max(0, current - PLATFORM_PAGE_SIZE))}
                  variant="secondary"
                >
                  Previous
                </Button>
                <span>Showing records from {offset + 1} to {offset + (adminsQuery.data?.length ?? 0)}</span>
                <Button
                  disabled={(adminsQuery.data?.length ?? 0) < PLATFORM_PAGE_SIZE || adminsQuery.isFetching}
                  onClick={() => setOffset((current) => current + PLATFORM_PAGE_SIZE)}
                  variant="secondary"
                >
                  Next
                </Button>
              </div>
              <p className="settings-note">The API returns offset-based pages without a total count.</p>
            </>
          ) : (
            <EmptyState
              title="No platform accounts found"
              description="The platform administrator endpoint returned an empty list."
            />
          )}
        </section>
      ) : (
        <section className="card card--padded">
          <h2>Platform account directory</h2>
          <p className="settings-note">This account can manage platform accounts but does not have platform.admins.read access to list them.</p>
        </section>
      )}

      {canRead && canManage && !adminsQuery.isError && adminsQuery.data ? (
        <section className="card card--padded" aria-label="Manage platform permissions">
          <h2>Manage administrator permissions</h2>
          <p className="settings-note">
            Permission changes are limited to other platform administrators. The backend rejects self-assignment and self-revocation.
          </p>
          {targets.length ? (
            <>
              <Select
                id="platform-permission-target"
                label="Target platform administrator"
                onChange={(event) => {
                  setSelectedTargetId(event.target.value)
                  setPermissionConfirmation(null)
                }}
                value={targetId}
              >
                {targets.map((target) => (
                  <option key={target.platform_user_id} value={target.platform_user_id}>
                    {target.first_name} {target.last_name} ({target.email})
                  </option>
                ))}
              </Select>
              <div className="settings-form-grid">
                <Select
                  id="platform-grant-permission"
                  label="Grant permission"
                  onChange={(event) => {
                    setSelectedGrantPermission(event.target.value)
                    setPermissionConfirmation(null)
                  }}
                  value={grantPermission}
                >
                  {grantablePermissions.map((permission) => (
                    <option key={permission} value={permission}>{permission}</option>
                  ))}
                </Select>
                <Button
                  disabled={permissionMutation.isPending || !grantPermission}
                  onClick={grantPermissionToTarget}
                >
                  Grant permission
                </Button>
                <Select
                  id="platform-revoke-permission"
                  label="Revoke permission"
                  onChange={(event) => {
                    setSelectedRevokePermission(event.target.value)
                    setPermissionConfirmation(null)
                  }}
                  value={revokePermission}
                >
                  {revocablePermissions.length
                    ? revocablePermissions.map((permission) => (
                      <option key={permission} value={permission}>{permission}</option>
                    ))
                    : <option value="">No assigned permissions</option>}
                </Select>
                <Button
                  disabled={permissionMutation.isPending || !revokePermission}
                  onClick={revokePermissionFromTarget}
                  variant="danger"
                >
                  Revoke permission
                </Button>
              </div>
              {permissionMutation.isError ? (
                <p className="form-control__error" role="alert">
                  {errorMessage(permissionMutation.error, 'The permission could not be changed.')}
                </p>
              ) : null}
              {permissionConfirmation ? (
                <div className="card card--padded" role="group" aria-label="Confirm platform permission change">
                  <h3>Confirm permission change</h3>
                  <p>
                    {permissionConfirmation.action === 'grant' ? 'Grant' : 'Revoke'}{' '}
                    <strong>{permissionConfirmation.permission}</strong> for platform account{' '}
                    <strong>{permissionConfirmation.targetUserId}</strong>?
                  </p>
                  <div className="settings-actions">
                    <Button disabled={permissionMutation.isPending} onClick={confirmPermissionChange}>
                      {permissionMutation.isPending ? 'Updating permission…' : 'Confirm permission change'}
                    </Button>
                    <Button
                      disabled={permissionMutation.isPending}
                      onClick={() => setPermissionConfirmation(null)}
                      type="button"
                      variant="secondary"
                    >
                      Cancel
                    </Button>
                  </div>
                </div>
              ) : null}
              {permissionMessage ? <p className="form-control__success" role="status">{permissionMessage}</p> : null}
            </>
          ) : (
            <p className="settings-note">No other platform administrator is available as a permission target.</p>
          )}
        </section>
      ) : null}
    </div>
  )
}
