import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import type { FormEvent } from 'react'
import { useTenantAuth } from '../../shared/auth/AuthProviders'
import { Button } from '../../shared/components/Button'
import { ErrorState, LoadingIndicator } from '../../shared/components/Feedback'
import { Input, Select } from '../../shared/components/FormControls'
import { PageHeader } from '../../shared/components/PageHeader'
import {
  getBranchSettings,
  getTenantNotifications,
  getTenantSettingsProfile,
  normalizeOrganizationProfile,
  saveBranchSettings,
  saveOrganizationProfile,
  type BranchSettingsRecord,
  type OrganizationProfile,
} from './settings-api'

function normalizeWebsite(value: string): string {
  const trimmed = value.trim()
  if (!trimmed) return ''
  try {
    return new URL(trimmed).toString()
  } catch {
    if (/^https?:\/\//i.test(trimmed)) {
      return trimmed
    }
    try {
      return new URL(`https://${trimmed}`).toString()
    } catch {
      return trimmed
    }
  }
}

function inferFullName(user: Record<string, unknown> | undefined): string {
  if (!user) return 'Signed-in account'
  const first = typeof user.first_name === 'string' ? user.first_name.trim() : ''
  const last = typeof user.last_name === 'string' ? user.last_name.trim() : ''
  const name = typeof user.name === 'string' ? user.name.trim() : ''
  if (name) return name
  return [first, last].filter(Boolean).join(' ') || 'Signed-in account'
}

export function SettingsPage() {
  const queryClient = useQueryClient()
  const { user } = useTenantAuth()

  const profileQuery = useQuery({
    queryKey: ['tenant-settings-profile'],
    queryFn: getTenantSettingsProfile,
    retry: false,
  })
  const branchesQuery = useQuery({
    queryKey: ['tenant-settings-branches'],
    queryFn: getBranchSettings,
    retry: false,
  })
  const notificationsQuery = useQuery({
    queryKey: ['tenant-settings-notifications'],
    queryFn: getTenantNotifications,
    retry: false,
  })

  const profileData = profileQuery.data
  const branches = branchesQuery.data ?? []
  const organizationData = useMemo(
    () => (profileData?.organization && typeof profileData.organization === 'object'
      ? profileData.organization
      : profileData?.tenant && typeof profileData.tenant === 'object'
        ? profileData.tenant
        : {}),
    [profileData],
  )
  const userData = useMemo(() => (profileData?.user && typeof profileData.user === 'object' ? profileData.user : user ?? {}), [profileData, user])

  const [organizationDraft, setOrganizationDraft] = useState<OrganizationProfile | null>(null)
  const [organizationError, setOrganizationError] = useState<string | null>(null)
  const [organizationSaved, setOrganizationSaved] = useState<string | null>(null)
  const [savingOrganization, setSavingOrganization] = useState(false)
  const [selectedBranchId, setSelectedBranchId] = useState('')
  const [branchDraft, setBranchDraft] = useState<BranchSettingsRecord | null>(null)
  const [branchError, setBranchError] = useState<string | null>(null)
  const [branchSaved, setBranchSaved] = useState<string | null>(null)
  const [savingBranch, setSavingBranch] = useState(false)

  const resolvedBranchId = selectedBranchId && branches.some((branch) => branch.branch_id === selectedBranchId)
    ? selectedBranchId
    : branches[0]?.branch_id ?? ''
  const selectedBranch = branches.find((branch) => branch.branch_id === resolvedBranchId) ?? null
  const organizationForm = organizationDraft ?? normalizeOrganizationProfile(organizationData)
  const branchForm = branchDraft ?? selectedBranch ?? null

  function handleBranchSelectionChange(nextBranchId: string) {
    setSelectedBranchId(nextBranchId)
    const nextBranch = branches.find((branch) => branch.branch_id === nextBranchId) ?? null
    setBranchDraft(nextBranch)
  }

  function updateOrganizationField(field: keyof OrganizationProfile, value: string) {
    setOrganizationDraft((current) => ({
      ...(current ?? normalizeOrganizationProfile(organizationData)),
      [field]: value,
    }))
    setOrganizationError(null)
    setOrganizationSaved(null)
  }

  function validateOrganization(): string | null {
    if (organizationForm.name.trim().length < 2) return 'Organization name must be at least 2 characters.'
    if (organizationForm.contact_email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(organizationForm.contact_email)) {
      return 'Enter a valid contact email address.'
    }
    if (organizationForm.website) {
      const candidate = normalizeWebsite(organizationForm.website)
      try {
        // Validating the URL ensures the backend contract receives a valid web address.
        // eslint-disable-next-line no-new
        new URL(candidate)
      } catch {
        return 'Enter a valid website URL.'
      }
    }
    return null
  }

  async function handleOrganizationSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const validationError = validateOrganization()
    if (validationError) {
      setOrganizationError(validationError)
      setOrganizationSaved(null)
      return
    }

    try {
      setSavingOrganization(true)
      setOrganizationError(null)
      await saveOrganizationProfile({
        ...organizationForm,
        website: normalizeWebsite(organizationForm.website),
      })
      setOrganizationSaved('Organization profile saved.')
      await queryClient.invalidateQueries({ queryKey: ['tenant-settings-profile'] })
    } catch (error) {
      setOrganizationError(error instanceof Error ? error.message : 'Organization settings could not be saved.')
    } finally {
      setSavingOrganization(false)
    }
  }

  function handleBranchFieldChange(field: keyof BranchSettingsRecord, value: string) {
    const currentBranch = branchForm ?? selectedBranch ?? null
    if (!currentBranch) {
      return
    }
    setBranchDraft({ ...currentBranch, [field]: value })
    setBranchError(null)
    setBranchSaved(null)
  }

  function validateBranch(): string | null {
    const currentBranch = branchForm ?? selectedBranch ?? null
    if (!currentBranch) return 'Select a branch before editing.'
    if (currentBranch.name.trim().length < 2) return 'Branch name must be at least 2 characters.'
    if (!currentBranch.slug.trim()) return 'Branch slug is required.'
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(currentBranch.slug.trim())) {
      return 'Branch slug must use lowercase letters, numbers, and hyphens only.'
    }
    return null
  }

  async function handleBranchSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!resolvedBranchId) {
      setBranchError('Select a branch before saving changes.')
      return
    }

    const validationError = validateBranch()
    if (validationError) {
      setBranchError(validationError)
      return
    }

    const currentBranch = branchForm ?? selectedBranch ?? null
    if (!currentBranch) {
      setBranchError('Select a branch before saving changes.')
      return
    }

    try {
      setSavingBranch(true)
      setBranchError(null)
      await saveBranchSettings(resolvedBranchId, {
        name: currentBranch.name,
        slug: currentBranch.slug,
        address: currentBranch.address ?? null,
        location: currentBranch.location ?? null,
        status: currentBranch.status ?? 'active',
      })
      setBranchSaved('Branch settings saved.')
      await queryClient.invalidateQueries({ queryKey: ['tenant-settings-branches'] })
    } catch (error) {
      setBranchError(error instanceof Error ? error.message : 'Branch settings could not be saved.')
    } finally {
      setSavingBranch(false)
    }
  }

  if (profileQuery.isLoading || branchesQuery.isLoading) {
    return <LoadingIndicator label="Loading settings" />
  }

  if (profileQuery.isError) {
    return (
      <ErrorState
        title="Unable to load settings"
        message={profileQuery.error instanceof Error ? profileQuery.error.message : 'The tenant settings could not be loaded.'}
      />
    )
  }

  if (notificationsQuery.isError) {
    return (
      <ErrorState
        title="Unable to load notifications"
        message={notificationsQuery.error instanceof Error ? notificationsQuery.error.message : 'The notification summary could not be loaded.'}
      />
    )
  }

  const notifications = notificationsQuery.data ?? []
  const userName = inferFullName(userData as Record<string, unknown>)
  const signedInRole = typeof profileData?.role === 'string' ? profileData.role : typeof userData.role === 'string' ? userData.role : 'member'
  const activeBranch = branchForm ?? selectedBranch ?? null

  return (
    <div className="settings-page">
      <PageHeader
        title="Settings"
        description="Manage your organization profile, branch details, account preferences, and notifications."
      />

      <div className="settings-quick-links">
        <Link className="card settings-quick-link" to="/app/structure">
          <span><strong>Organization structure</strong><small>Manage branches, regions, departments, and leadership</small></span>
          <span aria-hidden="true">→</span>
        </Link>
      </div>

      <div className="settings-grid">
        <section className="card card--padded" aria-label="Organization profile settings">
          <h2>Organization profile</h2>
          <form onSubmit={handleOrganizationSubmit}>
            <div className="settings-form-grid">
              <Input
                id="settings-organization-name"
                label="Organization name"
                onChange={(event) => updateOrganizationField('name', event.target.value)}
                value={organizationForm.name}
              />
              <Input
                id="settings-organization-type"
                label="Organization type"
                onChange={(event) => updateOrganizationField('organization_type', event.target.value)}
                value={organizationForm.organization_type}
              />
              <Input
                id="settings-organization-denomination"
                label="Denomination"
                onChange={(event) => updateOrganizationField('denomination', event.target.value)}
                value={organizationForm.denomination}
              />
              <Input
                id="settings-organization-location"
                label="Location"
                onChange={(event) => updateOrganizationField('location', event.target.value)}
                value={organizationForm.location}
              />
              <Input
                id="settings-organization-email"
                label="Contact email"
                onChange={(event) => updateOrganizationField('contact_email', event.target.value)}
                type="email"
                value={organizationForm.contact_email}
              />
              <Input
                id="settings-organization-phone"
                label="Phone number"
                onChange={(event) => updateOrganizationField('contact_phone', event.target.value)}
                value={organizationForm.contact_phone}
              />
              <div className="settings-form-full">
                <Input
                  id="settings-organization-website"
                  label="Website"
                  onChange={(event) => updateOrganizationField('website', event.target.value)}
                  value={organizationForm.website}
                />
              </div>
            </div>
            {organizationError ? <p className="form-control__error">{organizationError}</p> : null}
            {organizationSaved ? <p className="form-control__success">{organizationSaved}</p> : null}
            <div className="settings-actions">
              <Button disabled={savingOrganization} type="submit" variant="primary">
                {savingOrganization ? 'Saving…' : 'Save organization profile'}
              </Button>
            </div>
          </form>
        </section>

        <section className="card card--padded" aria-label="My profile details">
          <h2>My profile</h2>
          <dl className="settings-detail-list">
            <div>
              <dt>Signed-in account</dt>
              <dd>{userName}</dd>
            </div>
            <div>
              <dt>Email</dt>
              <dd>{typeof userData.email === 'string' ? userData.email : 'Not available'}</dd>
            </div>
            <div>
              <dt>Role</dt>
              <dd>{signedInRole}</dd>
            </div>
            <div>
              <dt>Tenant</dt>
              <dd>{typeof organizationData.name === 'string' ? organizationData.name : 'Unassigned'}</dd>
            </div>
          </dl>
          <p className="settings-note">
            Gatherly exposes the signed-in account profile through <code>/auth/me</code>. Member profile updates are not universally available through a separate account API, so this section remains read-only unless a verified backend route is added.
          </p>
        </section>

        <section className="card card--padded" aria-label="Branch settings">
          <h2>Branches</h2>
          {branchesQuery.isError ? (
            <ErrorState title="Unable to load branches" message={branchesQuery.error instanceof Error ? branchesQuery.error.message : 'The branch settings could not be loaded.'} />
          ) : activeBranch ? (
            <form onSubmit={handleBranchSubmit}>
              <div className="settings-form-grid">
                <Select
                  id="settings-branch-select"
                  label="Branch"
                  onChange={(event) => handleBranchSelectionChange(event.target.value)}
                  value={resolvedBranchId}
                >
                  {branchesQuery.data?.map((branch) => (
                    <option key={branch.branch_id} value={branch.branch_id}>{branch.name}</option>
                  ))}
                </Select>
                <Input
                  id="settings-branch-name"
                  label="Branch name"
                  onChange={(event) => handleBranchFieldChange('name', event.target.value)}
                  value={activeBranch.name}
                />
                <Input
                  id="settings-branch-slug"
                  label="Slug"
                  onChange={(event) => handleBranchFieldChange('slug', event.target.value)}
                  value={activeBranch.slug}
                />
                <Input
                  id="settings-branch-address"
                  label="Address"
                  onChange={(event) => handleBranchFieldChange('address', event.target.value)}
                  value={activeBranch.address ?? ''}
                />
                <Input
                  id="settings-branch-location"
                  label="Location"
                  onChange={(event) => handleBranchFieldChange('location', event.target.value)}
                  value={activeBranch.location ?? ''}
                />
                <Select
                  id="settings-branch-status"
                  label="Status"
                  onChange={(event) => handleBranchFieldChange('status', event.target.value)}
                  value={activeBranch.status}
                >
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </Select>
              </div>
              {branchError ? <p className="form-control__error">{branchError}</p> : null}
              {branchSaved ? <p className="form-control__success">{branchSaved}</p> : null}
              <div className="settings-actions">
                <Button disabled={savingBranch} type="submit" variant="primary">
                  {savingBranch ? 'Saving…' : 'Save branch settings'}
                </Button>
              </div>
            </form>
          ) : (
            <p className="settings-note">No branches are available for this organization.</p>
          )}
        </section>

        <section className="card card--padded" aria-label="Security settings">
          <h2>Security</h2>
          <p className="settings-note">
            Password changes, current-password verification, session revocation, and active session management are not exposed through a verified tenant API contract in this codebase. The backend enforces authorization, and this section intentionally does not create or expose unsupported account-management actions.
          </p>
        </section>

        <section className="card card--padded" aria-label="Notification settings">
          <h2>Notifications</h2>
          {notificationsQuery.isLoading ? <LoadingIndicator label="Loading notifications" /> : notifications.length === 0 ? (
            <p className="settings-note">No notification records are available from the backend yet.</p>
          ) : (
            <ul className="settings-list">
              {notifications.slice(0, 3).map((notification, index) => (
                <li key={notification.notification_id ?? notification.id ?? `notification-${index}`}>
                  <strong>{typeof notification.title === 'string' ? notification.title : 'Notification'}</strong>
                  <span>{typeof notification.message === 'string' ? notification.message : typeof notification.content === 'string' ? notification.content : 'No message provided.'}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card card--padded" aria-label="Connected settings tools">
          <h2>Connected systems</h2>
          <div className="settings-link-grid">
            <Link to="/app/communications">Communications</Link>
            <Link to="/app/billing">Billing</Link>
            <Link to="/app/structure">Organization structure</Link>
          </div>
        </section>
      </div>
    </div>
  )
}
