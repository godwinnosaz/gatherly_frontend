import {
  Building2,
  ChevronRight,
  GitBranch,
  Layers3,
  Map,
  Network,
  Plus,
  RefreshCw,
  Shield,
  Users,
} from 'lucide-react'
import { useState, type FormEvent, type ReactNode } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query'
import { ApiError } from '../../shared/api/api-error'
import { useTenantAuth } from '../../shared/auth/AuthProviders'
import { Badge } from '../../shared/components/Badge'
import { Button } from '../../shared/components/Button'
import { EmptyState, ErrorState, LoadingIndicator } from '../../shared/components/Feedback'
import { PageHeader } from '../../shared/components/PageHeader'
import {
  getBranch,
  getBranchUsers,
  getBranches,
  getDepartments,
  getMembers,
  getRegion,
  getRegions,
  getRegionSupervisors,
  runStructureMutation,
  structureQueryKey,
  type Branch,
  type Department,
  type Member,
  type Region,
} from './organization-structure-api'

type StructureSection = 'overview' | 'branches' | 'regions' | 'departments' | 'leadership'
type BranchForm = {
  id: string
  name: string
  slug: string
  address: string
  location: string
  region_id: string
}
type RegionForm = { id: string; name: string; code: string; description: string }
type DepartmentForm = {
  id: string
  name: string
  description: string
  leader_id: string
  status: string
}

const sections: { id: StructureSection; label: string; icon: ReactNode }[] = [
  { id: 'overview', label: 'Overview', icon: <Network aria-hidden="true" size={16} /> },
  { id: 'branches', label: 'Branches', icon: <GitBranch aria-hidden="true" size={16} /> },
  { id: 'regions', label: 'Regions', icon: <Map aria-hidden="true" size={16} /> },
  { id: 'departments', label: 'Departments', icon: <Layers3 aria-hidden="true" size={16} /> },
  { id: 'leadership', label: 'Leadership', icon: <Users aria-hidden="true" size={16} /> },
]

const emptyBranchForm: BranchForm = {
  id: '',
  name: '',
  slug: '',
  address: '',
  location: '',
  region_id: '',
}
const emptyRegionForm: RegionForm = { id: '', name: '', code: '', description: '' }
const emptyDepartmentForm: DepartmentForm = {
  id: '',
  name: '',
  description: '',
  leader_id: '',
  status: 'active',
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function display(value: unknown, fallback = 'Not provided'): string {
  return typeof value === 'string' && value.trim() ? value : fallback
}

function personName(person: Record<string, unknown>): string {
  const nested = isRecord(person.user) ? person.user : person
  const first = display(nested.first_name, '')
  const last = display(nested.last_name, '')
  return display(nested.name, `${first} ${last}`.trim() || display(nested.email, 'Organization member'))
}

function getErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    return error.message
  }
  return error instanceof Error ? error.message : 'The request could not be completed.'
}

function getSection(pathname: string): StructureSection {
  const slug = pathname.split('/').filter(Boolean).at(-1)
  return sections.some((section) => section.id === slug) ? (slug as StructureSection) : 'overview'
}

function Field({
  label,
  children,
}: {
  label: string
  children: ReactNode
}) {
  return (
    <label className="structure-field">
      <span>{label}</span>
      {children}
    </label>
  )
}

function ActionError({ message }: { message: string }) {
  return (
    <div className="auth-form__error structure-action-error" role="alert">
      {message}
    </div>
  )
}

function InlineQueryError({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  return (
    <ErrorState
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

function SectionNav() {
  return (
    <nav aria-label="Organization structure" className="structure-nav">
      {sections.map(({ icon, id, label }) => (
        <NavLink
          className={({ isActive }) => `structure-nav__link${isActive ? ' is-active' : ''}`}
          end={id === 'overview'}
          key={id}
          to={id === 'overview' ? '/app/structure' : `/app/structure/${id}`}
        >
          {icon}
          <span>{label}</span>
        </NavLink>
      ))}
    </nav>
  )
}

export function OrganizationStructurePage() {
  const location = useLocation()
  const activeSection = getSection(location.pathname)
  const queryClient = useQueryClient()
  const { user } = useTenantAuth()
  const role = typeof user?.role === 'string' ? user.role : ''
  const isOrganizationAdmin = role === 'super_admin' || role === 'fellowship_admin'
  const canCreateBranches = role === 'super_admin'
  const canManageRegions = ['super_admin', 'pastor', 'platform_admin'].includes(role)
  const canManageDepartments = isOrganizationAdmin
  const canAssignLeadership = ['super_admin', 'fellowship_admin', 'fellowship_coordinator'].includes(role)
  const canAssignRegionalLeadership = ['super_admin', 'pastor', 'platform_admin'].includes(role)
  const needsBranches = ['overview', 'branches', 'regions', 'leadership'].includes(activeSection)
  const needsRegions = ['overview', 'branches', 'regions', 'leadership'].includes(activeSection)
  const needsDepartments = ['overview', 'departments', 'leadership'].includes(activeSection)
  const needsMembers = ['departments', 'leadership'].includes(activeSection)

  const [branchForm, setBranchForm] = useState<BranchForm | null>(null)
  const [regionForm, setRegionForm] = useState<RegionForm | null>(null)
  const [departmentForm, setDepartmentForm] = useState<DepartmentForm | null>(null)
  const [branchToView, setBranchToView] = useState('')
  const [regionToView, setRegionToView] = useState('')
  const [selectedBranchByRegion, setSelectedBranchByRegion] = useState<Record<string, string>>({})
  const [selectedUserByBranch, setSelectedUserByBranch] = useState<Record<string, string>>({})
  const [selectedUserByRegion, setSelectedUserByRegion] = useState<Record<string, string>>({})
  const [actionError, setActionError] = useState('')

  const branchesQuery = useQuery({
    queryKey: [...structureQueryKey, 'branches', 'all'],
    queryFn: () => getBranches(),
    enabled: needsBranches,
  })
  const regionsQuery = useQuery({
    queryKey: [...structureQueryKey, 'regions'],
    queryFn: getRegions,
    enabled: needsRegions,
  })
  const departmentsQuery = useQuery({
    queryKey: [...structureQueryKey, 'departments'],
    queryFn: getDepartments,
    enabled: needsDepartments,
  })
  const membersQuery = useQuery({
    queryKey: [...structureQueryKey, 'members'],
    queryFn: getMembers,
    enabled: needsMembers,
  })
  const branchDetailsQuery = useQuery({
    queryKey: [...structureQueryKey, 'branch-detail', branchToView],
    queryFn: () => getBranch(branchToView),
    enabled: activeSection === 'branches' && Boolean(branchToView),
  })
  const regionDetailsQuery = useQuery({
    queryKey: [...structureQueryKey, 'region-detail', regionToView],
    queryFn: () => getRegion(regionToView),
    enabled: activeSection === 'regions' && Boolean(regionToView),
  })

  const branchUsersQueries = useQueries({
    queries: (branchesQuery.data ?? []).map((branch) => ({
      queryKey: [...structureQueryKey, 'branch-users', branch.branch_id],
      queryFn: () => getBranchUsers(branch.branch_id),
      enabled: activeSection === 'leadership',
    })),
  })
  const regionSupervisorQueries = useQueries({
    queries: (regionsQuery.data ?? []).map((region) => ({
      queryKey: [...structureQueryKey, 'region-supervisors', region.region_id],
      queryFn: () => getRegionSupervisors(region.region_id),
      enabled: activeSection === 'leadership',
    })),
  })

  const mutation = useMutation({
    mutationFn: runStructureMutation,
    onSuccess: async () => {
      setActionError('')
      await queryClient.invalidateQueries({ queryKey: structureQueryKey })
    },
  })

  const branches = branchesQuery.data ?? []
  const regions = regionsQuery.data ?? []
  const departments = departmentsQuery.data ?? []
  const members = membersQuery.data ?? []
  const linkedMembers = members.filter((member) => member.user_id)

  async function submitMutation(command: Parameters<typeof runStructureMutation>[0]) {
    setActionError('')
    try {
      await mutation.mutateAsync(command)
      return true
    } catch (error) {
      setActionError(getErrorMessage(error))
      return false
    }
  }

  function submitBranch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!branchForm || !branchForm.name.trim()) {
      setActionError('Enter a branch name.')
      return
    }
    const payload = {
      name: branchForm.name.trim(),
      ...(branchForm.id ? { slug: branchForm.slug.trim() } : {}),
      address: branchForm.address.trim(),
      location: branchForm.location.trim(),
      region_id: branchForm.region_id || null,
    }
    void submitMutation(
      branchForm.id
        ? { type: 'update-branch', id: branchForm.id, payload }
        : { type: 'create-branch', payload },
    ).then((succeeded) => {
      if (succeeded) setBranchForm(null)
    })
  }

  function submitRegion(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!regionForm || !regionForm.name.trim()) {
      setActionError('Enter a region name.')
      return
    }
    const payload = {
      name: regionForm.name.trim(),
      code: regionForm.code.trim(),
      description: regionForm.description.trim(),
    }
    void submitMutation(
      regionForm.id
        ? { type: 'update-region', id: regionForm.id, payload }
        : { type: 'create-region', payload },
    ).then((succeeded) => {
      if (succeeded) setRegionForm(null)
    })
  }

  function submitDepartment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!departmentForm || !departmentForm.name.trim()) {
      setActionError('Enter a department name.')
      return
    }
    const duplicate = departments.some(
      (department) =>
        department.department_id !== departmentForm.id &&
        department.name.trim().toLocaleLowerCase() === departmentForm.name.trim().toLocaleLowerCase(),
    )
    if (duplicate) {
      setActionError('A department with this name already exists.')
      return
    }
    const payload = {
      name: departmentForm.name.trim(),
      description: departmentForm.description.trim(),
      leader_id: departmentForm.leader_id || null,
      status: departmentForm.status,
    }
    void submitMutation(
      departmentForm.id
        ? { type: 'update-department', id: departmentForm.id, payload }
        : { type: 'create-department', payload },
    ).then((succeeded) => {
      if (succeeded) setDepartmentForm(null)
    })
  }

  const titleBySection: Record<StructureSection, string> = {
    overview: 'Organization structure',
    branches: 'Branches',
    regions: 'Regions',
    departments: 'Departments',
    leadership: 'Leadership',
  }
  const descriptionBySection: Record<StructureSection, string> = {
    overview: 'A live view of the branches, regions, departments, and leadership available to your account.',
    branches: 'Create and maintain branch records within your authorized organization scope.',
    regions: 'Group branches into regions and manage regional supervisors.',
    departments: 'Maintain organization departments and their member leaders.',
    leadership: 'Review existing leadership assignments and manage supported assignments.',
  }

  const pageAction =
    activeSection === 'branches' && canCreateBranches ? (
      <Button onClick={() => setBranchForm(emptyBranchForm)} type="button">
        <Plus aria-hidden="true" size={16} />
        Add branch
      </Button>
    ) : activeSection === 'regions' && canManageRegions ? (
      <Button onClick={() => setRegionForm(emptyRegionForm)} type="button">
        <Plus aria-hidden="true" size={16} />
        Add region
      </Button>
    ) : activeSection === 'departments' && canManageDepartments ? (
      <Button onClick={() => setDepartmentForm(emptyDepartmentForm)} type="button">
        <Plus aria-hidden="true" size={16} />
        Add department
      </Button>
    ) : undefined

  const anyLoading =
    (branchesQuery.isLoading && needsBranches) ||
    (regionsQuery.isLoading && needsRegions) ||
    (departmentsQuery.isLoading && needsDepartments) ||
    (membersQuery.isLoading && needsMembers)

  return (
    <div className="structure-page">
      <PageHeader
        action={pageAction}
        description={descriptionBySection[activeSection]}
        title={titleBySection[activeSection]}
      />
      <div className="structure-context">
        <Shield aria-hidden="true" size={15} />
        <span>Branch context follows your authenticated account permissions; no branch override is selected.</span>
      </div>
      <SectionNav />
      {actionError ? <ActionError message={actionError} /> : null}
      {anyLoading ? (
        <LoadingIndicator label="Loading organization structure" />
      ) : (
        <>
          {activeSection === 'overview' ? (
            <OverviewSection
              branches={branches}
              branchesError={branchesQuery.error}
              departments={departments}
              departmentsError={departmentsQuery.error}
              onRetry={() => {
                void branchesQuery.refetch()
                void departmentsQuery.refetch()
                void regionsQuery.refetch()
              }}
              regions={regions}
              regionsError={regionsQuery.error}
            />
          ) : null}
          {activeSection === 'branches' ? (
            <BranchesSection
              branches={branches}
              canCreateBranches={canCreateBranches}
              canManageBranches={isOrganizationAdmin}
              disabled={mutation.isPending}
              error={branchesQuery.error}
              form={branchForm}
              onCloseForm={() => setBranchForm(null)}
              onEdit={(branch) =>
                setBranchForm({
                  id: branch.branch_id,
                  name: branch.name,
                  slug: branch.slug,
                  address: branch.address ?? '',
                  location: branch.location ?? '',
                  region_id: branch.region_id ?? '',
                })
              }
              onSubmit={submitBranch}
              onView={(id) => setBranchToView(id)}
              onDeactivate={(branch) => {
                if (window.confirm(`Deactivate ${branch.name}? This will not delete its records.`)) {
                  void submitMutation({ type: 'deactivate-branch', id: branch.branch_id })
                }
              }}
              onReactivate={(branch) =>
                void submitMutation({
                  type: 'update-branch',
                  id: branch.branch_id,
                  payload: {
                    name: branch.name,
                    slug: branch.slug,
                    address: branch.address,
                    location: branch.location,
                    region_id: branch.region_id,
                    status: 'active',
                  },
                })
              }
              onChangeForm={setBranchForm}
              regions={regions}
              regionsError={regionsQuery.error}
              onRetry={() => void branchesQuery.refetch()}
              selectedBranchId={branchToView}
              selectedBranch={branchDetailsQuery.data}
              selectedBranchError={branchDetailsQuery.error}
              selectedBranchLoading={branchDetailsQuery.isLoading}
              onCloseDetails={() => setBranchToView('')}
            />
          ) : null}
          {activeSection === 'regions' ? (
            <RegionsSection
              branches={branches.filter((branch) => branch.status === 'active')}
              disabled={mutation.isPending}
              error={regionsQuery.error}
              form={regionForm}
              onChangeForm={setRegionForm}
              onCloseForm={() => setRegionForm(null)}
              onSubmit={submitRegion}
              onEdit={(region) =>
                setRegionForm({
                  id: region.region_id,
                  name: region.name,
                  code: region.code ?? '',
                  description: region.description ?? '',
                })
              }
              onArchive={(region) => {
                if (window.confirm(`Archive ${region.name}? Its branches will become unassigned.`)) {
                  void submitMutation({ type: 'archive-region', id: region.region_id })
                }
              }}
              onAssignBranch={(regionId, branchId) => {
                void submitMutation({ type: 'assign-region-branch', id: regionId, branchId })
              }}
              onRemoveBranch={(regionId, branchId) => {
                if (window.confirm('Remove this branch from the region?')) {
                  void submitMutation({ type: 'remove-region-branch', id: regionId, branchId })
                }
              }}
              selectedBranchByRegion={selectedBranchByRegion}
              onSelectBranch={(regionId, branchId) =>
                setSelectedBranchByRegion((current) => ({ ...current, [regionId]: branchId }))
              }
              onView={(id) => setRegionToView(id)}
              selectedRegionId={regionToView}
              selectedRegion={regionDetailsQuery.data}
              selectedRegionError={regionDetailsQuery.error}
              selectedRegionLoading={regionDetailsQuery.isLoading}
              onCloseDetails={() => setRegionToView('')}
              regions={regions}
              onRetry={() => void regionsQuery.refetch()}
            />
          ) : null}
          {activeSection === 'departments' ? (
            <DepartmentsSection
              departments={departments}
              error={departmentsQuery.error}
              disabled={mutation.isPending}
              form={departmentForm}
              members={members}
              membersError={membersQuery.error}
              onChangeForm={setDepartmentForm}
              onCloseForm={() => setDepartmentForm(null)}
              onSubmit={submitDepartment}
              onEdit={(department) =>
                setDepartmentForm({
                  id: department.department_id,
                  name: department.name,
                  description: department.description ?? '',
                  leader_id: department.leader_id ?? department.leader_member_id ?? '',
                  status: department.status || 'active',
                })
              }
              onDeactivate={(department) => {
                if (window.confirm(`Deactivate ${department.name}?`)) {
                  void submitMutation({
                    type: 'deactivate-department',
                    id: department.department_id,
                  })
                }
              }}
              onRetry={() => void departmentsQuery.refetch()}
            />
          ) : null}
          {activeSection === 'leadership' ? (
            <LeadershipSection
              branches={branches}
              branchQueries={branchUsersQueries}
              canAssign={canAssignLeadership}
              canAssignRegions={canAssignRegionalLeadership}
              departments={departments}
              members={linkedMembers}
              membersError={membersQuery.error}
              onAssignBranch={(branchId, userId) =>
                void submitMutation({ type: 'assign-branch-leader', id: branchId, userId })
              }
              onRemoveBranch={(branchId, userId) => {
                if (window.confirm('Remove this user’s branch access?')) {
                  void submitMutation({ type: 'remove-branch-leader', id: branchId, userId })
                }
              }}
              onAssignRegion={(regionId, userId) =>
                void submitMutation({ type: 'assign-region-supervisor', id: regionId, userId })
              }
              onRemoveRegion={(regionId, userId) => {
                if (window.confirm('Revoke this regional supervisor assignment?')) {
                  void submitMutation({ type: 'remove-region-supervisor', id: regionId, userId })
                }
              }}
              onSelectBranchUser={(branchId, userId) =>
                setSelectedUserByBranch((current) => ({ ...current, [branchId]: userId }))
              }
              onSelectRegionUser={(regionId, userId) =>
                setSelectedUserByRegion((current) => ({ ...current, [regionId]: userId }))
              }
              selectedUserByBranch={selectedUserByBranch}
              selectedUserByRegion={selectedUserByRegion}
              regions={regions}
              regionQueries={regionSupervisorQueries}
            />
          ) : null}
        </>
      )}
    </div>
  )
}

function OverviewSection({
  branches,
  branchesError,
  departments,
  departmentsError,
  regions,
  regionsError,
  onRetry,
}: {
  branches: Branch[]
  branchesError: unknown
  departments: Department[]
  departmentsError: unknown
  regions: Region[]
  regionsError: unknown
  onRetry: () => void
}) {
  if (branchesError) return <InlineQueryError error={branchesError} onRetry={onRetry} />
  const regionCount = regionsError ? 'Unavailable' : String(regions.length)
  const departmentCount = departmentsError ? 'Unavailable' : String(departments.length)
  const groupedRegions = regions.map((region) => ({
    region,
    branches: branches.filter((branch) => branch.region_id === region.region_id),
  }))
  const unassignedBranches = branches.filter((branch) => !branch.region_id)

  return (
    <div className="structure-stack">
      <div className="structure-context structure-context--muted">
        <Building2 aria-hidden="true" size={16} />
        <span>
          Counts reflect records returned to your account; unavailable data is not replaced with sample values.
        </span>
      </div>
      <div className="structure-stats">
        <StatCard label="Branches" value={String(branches.length)} icon={<GitBranch size={18} />} />
        <StatCard
          label="Regions"
          value={regionCount}
          icon={<Map size={18} />}
          unavailable={Boolean(regionsError)}
        />
        <StatCard
          label="Departments"
          value={departmentCount}
          icon={<Layers3 size={18} />}
          unavailable={Boolean(departmentsError)}
        />
        <StatCard
          label="Leadership"
          value="View assignments"
          icon={<Users size={18} />}
          link="/app/structure/leadership"
        />
      </div>
      <section className="card card--padded">
        <div className="structure-section-heading">
          <div>
            <h2>Organization hierarchy</h2>
            <p>Branches are grouped under the regions returned by the API.</p>
          </div>
          <Badge>Live organization data</Badge>
        </div>
        {regionsError ? (
          <p className="structure-muted">Region data is unavailable to this account.</p>
        ) : groupedRegions.length ? (
          <div className="hierarchy-list">
            {groupedRegions.map(({ branches: regionBranches, region }) => (
              <article className="hierarchy-region" key={region.region_id}>
                <h3>{region.name}</h3>
                {regionBranches.length ? (
                  <ul>
                    {regionBranches.map((branch) => (
                      <li key={branch.branch_id}>
                        <ChevronRight aria-hidden="true" size={14} />
                        {branch.name}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p>No branches are currently associated with this region.</p>
                )}
              </article>
            ))}
            {unassignedBranches.length ? (
              <article className="hierarchy-region">
                <h3>Unassigned branches</h3>
                <ul>
                  {unassignedBranches.map((branch) => (
                    <li key={branch.branch_id}>
                      <ChevronRight aria-hidden="true" size={14} />
                      {branch.name}
                    </li>
                  ))}
                </ul>
              </article>
            ) : null}
          </div>
        ) : (
          <EmptyState
            title="No regions found"
            description="Create a region when your organization is ready to group branches."
          />
        )}
      </section>
    </div>
  )
}

function StatCard({
  icon,
  label,
  value,
  unavailable = false,
  link,
}: {
  icon: ReactNode
  label: string
  value: string
  unavailable?: boolean
  link?: string
}) {
  const content = (
    <>
      <span className="structure-stat__icon">{icon}</span>
      <span className="structure-stat__label">{label}</span>
      <strong>{value}</strong>
      {unavailable ? <small>Access or data unavailable</small> : null}
    </>
  )
  return link ? (
    <NavLink className="card structure-stat structure-stat--link" to={link}>
      {content}
    </NavLink>
  ) : (
    <div className="card structure-stat">{content}</div>
  )
}

function BranchesSection({
  branches,
  canCreateBranches,
  canManageBranches,
  disabled,
  error,
  form,
  onCloseForm,
  onSubmit,
  onChangeForm,
  onEdit,
  onView,
  onDeactivate,
  onReactivate,
  regions,
  regionsError,
  onRetry,
  selectedBranchId,
  selectedBranch,
  selectedBranchError,
  selectedBranchLoading,
  onCloseDetails,
}: {
  branches: Branch[]
  canCreateBranches: boolean
  canManageBranches: boolean
  disabled: boolean
  error: unknown
  form: BranchForm | null
  onCloseForm: () => void
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
  onChangeForm: (form: BranchForm | null) => void
  onEdit: (branch: Branch) => void
  onView: (id: string) => void
  onDeactivate: (branch: Branch) => void
  onReactivate: (branch: Branch) => void
  regions: Region[]
  regionsError: unknown
  onRetry: () => void
  selectedBranchId: string
  selectedBranch?: Branch
  selectedBranchError: unknown
  selectedBranchLoading: boolean
  onCloseDetails: () => void
}) {
  if (error) return <InlineQueryError error={error} onRetry={onRetry} />
  return (
    <div className="structure-stack">
      {form ? (
        <form className="card card--padded structure-form" onSubmit={onSubmit}>
          <div className="structure-section-heading">
            <h2>{form.id ? 'Edit branch' : 'Create branch'}</h2>
            <button className="button button--ghost button--small" onClick={onCloseForm} type="button">
              Cancel
            </button>
          </div>
          <div className="structure-form-grid">
            <Field label="Branch name">
              <input
                autoComplete="organization"
                className="form-control__input"
                onChange={(event) => onChangeForm({ ...form, name: event.target.value })}
                required
                value={form.name}
              />
            </Field>
            {form.id ? (
              <Field label="Branch slug">
                <input
                  className="form-control__input"
                  onChange={(event) => onChangeForm({ ...form, slug: event.target.value })}
                  required
                  value={form.slug}
                />
              </Field>
            ) : null}
            <Field label="Location">
              <input
                className="form-control__input"
                onChange={(event) => onChangeForm({ ...form, location: event.target.value })}
                value={form.location}
              />
            </Field>
            <Field label="Address">
              <input
                className="form-control__input"
                onChange={(event) => onChangeForm({ ...form, address: event.target.value })}
                value={form.address}
              />
            </Field>
            <Field label="Region">
              <select
                className="form-control__input"
                disabled={Boolean(regionsError)}
                onChange={(event) => onChangeForm({ ...form, region_id: event.target.value })}
                value={form.region_id}
              >
                <option value="">Unassigned</option>
                {regions.map((region) => (
                  <option key={region.region_id} value={region.region_id}>
                    {region.name}
                  </option>
                ))}
              </select>
              {regionsError ? <small>Region associations are unavailable to this account.</small> : null}
            </Field>
          </div>
          <Button disabled={disabled} type="submit">
            {disabled ? 'Saving…' : form.id ? 'Save branch' : 'Create branch'}
          </Button>
        </form>
      ) : null}
      {branches.length ? (
        <div className="table-scroll">
          <table className="table structure-table">
            <thead>
              <tr>
                <th scope="col">Branch</th>
                <th scope="col">Location</th>
                <th scope="col">Region</th>
                <th scope="col">Status</th>
                <th scope="col">Actions</th>
              </tr>
            </thead>
            <tbody>
              {branches.map((branch) => (
                <tr key={branch.branch_id}>
                  <td>
                    <strong>{branch.name}</strong>
                    <small>{branch.slug}</small>
                  </td>
                  <td>{display(branch.location)}</td>
                  <td>{regions.find((region) => region.region_id === branch.region_id)?.name ?? 'Unassigned'}</td>
                  <td>
                    <Badge className={branch.status === 'inactive' ? 'badge--neutral' : undefined}>
                      {branch.status || 'active'}
                    </Badge>
                  </td>
                  <td>
                    <div className="structure-actions">
                      <Button onClick={() => onView(branch.branch_id)} type="button" variant="secondary">
                        Details
                      </Button>
                      {canManageBranches && branch.status !== 'inactive' ? (
                        <Button onClick={() => onEdit(branch)} type="button" variant="ghost">
                          Edit
                        </Button>
                      ) : null}
                      {canCreateBranches && branch.status === 'inactive' ? (
                        <Button onClick={() => onReactivate(branch)} type="button" variant="secondary">
                          Reactivate
                        </Button>
                      ) : null}
                      {canCreateBranches && branch.status !== 'inactive' ? (
                        <Button onClick={() => onDeactivate(branch)} type="button" variant="danger">
                          Deactivate
                        </Button>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <EmptyState
          title="No branches available"
          description="The API returned no branches in your account scope."
          action={
            canCreateBranches ? (
              <Button onClick={() => onChangeForm(emptyBranchForm)} type="button">
                <Plus aria-hidden="true" size={16} />
                Add branch
              </Button>
            ) : undefined
          }
        />
      )}
      {selectedBranchId ? (
        <section aria-live="polite" className="card card--padded">
          <div className="structure-section-heading">
            <h2>Branch details</h2>
            <button className="button button--ghost button--small" onClick={onCloseDetails} type="button">
              Close
            </button>
          </div>
          {selectedBranchLoading ? <LoadingIndicator label="Loading branch details" /> : null}
          {selectedBranchError ? (
            <ErrorState message={getErrorMessage(selectedBranchError)} />
          ) : selectedBranch ? (
            <dl className="structure-details">
              <div><dt>Name</dt><dd>{selectedBranch.name}</dd></div>
              <div><dt>Address</dt><dd>{display(selectedBranch.address)}</dd></div>
              <div><dt>Location</dt><dd>{display(selectedBranch.location)}</dd></div>
              <div><dt>Status</dt><dd>{display(selectedBranch.status)}</dd></div>
            </dl>
          ) : null}
        </section>
      ) : null}
    </div>
  )
}

function RegionsSection({
  regions,
  onRetry,
  branches,
  disabled,
  error,
  form,
  onChangeForm,
  onCloseForm,
  onSubmit,
  onEdit,
  onArchive,
  onAssignBranch,
  onRemoveBranch,
  selectedBranchByRegion,
  onSelectBranch,
  onView,
  selectedRegionId,
  selectedRegion,
  selectedRegionError,
  selectedRegionLoading,
  onCloseDetails,
}: {
  regions: Region[]
  onRetry: () => void
  branches: Branch[]
  disabled: boolean
  error: unknown
  form: RegionForm | null
  onChangeForm: (form: RegionForm | null) => void
  onCloseForm: () => void
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
  onEdit: (region: Region) => void
  onArchive: (region: Region) => void
  onAssignBranch: (regionId: string, branchId: string) => void
  onRemoveBranch: (regionId: string, branchId: string) => void
  selectedBranchByRegion: Record<string, string>
  onSelectBranch: (regionId: string, branchId: string) => void
  onView: (id: string) => void
  selectedRegionId: string
  selectedRegion?: Region & { branches?: Branch[]; supervisors?: unknown[] }
  selectedRegionError: unknown
  selectedRegionLoading: boolean
  onCloseDetails: () => void
}) {
  const { user } = useTenantAuth()
  const canManage = ['super_admin', 'pastor', 'platform_admin'].includes(
    typeof user?.role === 'string' ? user.role : '',
  )
  if (error) {
    return error instanceof ApiError && error.statusCode === 403 ? (
      <ErrorState message="Your account is not authorized to view organization regions." />
    ) : (
      <InlineQueryError error={error} onRetry={onRetry} />
    )
  }
  return (
    <div className="structure-stack">
      {!canManage ? (
        <div className="structure-context structure-context--muted">
          Regions are read-only for your current role. The API remains authoritative for all changes.
        </div>
      ) : null}
      {form && canManage ? (
        <form className="card card--padded structure-form" onSubmit={onSubmit}>
          <div className="structure-section-heading">
            <h2>{form.id ? 'Edit region' : 'Create region'}</h2>
            <button className="button button--ghost button--small" onClick={onCloseForm} type="button">
              Cancel
            </button>
          </div>
          <div className="structure-form-grid">
            <Field label="Region name">
              <input
                className="form-control__input"
                onChange={(event) => onChangeForm({ ...form, name: event.target.value })}
                required
                value={form.name}
              />
            </Field>
            <Field label="Code">
              <input
                className="form-control__input"
                onChange={(event) => onChangeForm({ ...form, code: event.target.value })}
                value={form.code}
              />
            </Field>
            <Field label="Description">
              <input
                className="form-control__input"
                onChange={(event) => onChangeForm({ ...form, description: event.target.value })}
                value={form.description}
              />
            </Field>
          </div>
          <Button disabled={disabled} type="submit">{disabled ? 'Saving…' : 'Save region'}</Button>
        </form>
      ) : null}
      {regions.length ? (
        <div className="structure-card-grid">
          {regions.map((region) => {
            const assignedBranches = branches.filter((branch) => branch.region_id === region.region_id)
            const availableBranches = branches.filter((branch) => branch.region_id !== region.region_id)
            return (
              <article className="card card--padded structure-region-card" key={region.region_id}>
                <div className="structure-section-heading">
                  <div>
                    <h2>{region.name}</h2>
                    <p>{display(region.code, 'No region code')}</p>
                  </div>
                  <Badge>{region.status || 'active'}</Badge>
                </div>
                <p>{display(region.description, 'No description provided.')}</p>
                <p className="structure-muted">{assignedBranches.length} associated branch(es)</p>
                <div className="structure-actions">
                  <Button onClick={() => onView(region.region_id)} type="button" variant="secondary">Details</Button>
                  {canManage ? (
                    <>
                      <Button onClick={() => onEdit(region)} type="button" variant="ghost">Edit</Button>
                      <Button onClick={() => onArchive(region)} type="button" variant="danger">Archive</Button>
                    </>
                  ) : null}
                </div>
                {canManage ? (
                  <div className="structure-association">
                    <label className="structure-field">
                      <span>Add branch to region</span>
                      <select
                        className="form-control__input"
                        onChange={(event) => onSelectBranch(region.region_id, event.target.value)}
                        value={selectedBranchByRegion[region.region_id] ?? ''}
                      >
                        <option value="">Select an unassigned branch</option>
                        {availableBranches.map((branch) => (
                          <option key={branch.branch_id} value={branch.branch_id}>{branch.name}</option>
                        ))}
                      </select>
                    </label>
                    <Button
                      disabled={disabled || !selectedBranchByRegion[region.region_id]}
                      onClick={() => {
                        const branchId = selectedBranchByRegion[region.region_id]
                        if (branchId) onAssignBranch(region.region_id, branchId)
                      }}
                      type="button"
                      variant="secondary"
                    >
                      Assign branch
                    </Button>
                  </div>
                ) : null}
                {assignedBranches.length ? (
                  <ul className="structure-assigned-list">
                    {assignedBranches.map((branch) => (
                      <li key={branch.branch_id}>
                        <span>{branch.name}</span>
                        {canManage ? (
                          <button
                            className="button button--ghost button--small"
                            onClick={() => onRemoveBranch(region.region_id, branch.branch_id)}
                            type="button"
                          >
                            Remove
                          </button>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="structure-muted">No branches assigned.</p>
                )}
              </article>
            )
          })}
        </div>
      ) : (
        <EmptyState title="No regions found" description="No region records were returned by the API." />
      )}
      {selectedRegionId ? (
        <section className="card card--padded">
          <div className="structure-section-heading">
            <h2>Region details</h2>
            <button className="button button--ghost button--small" onClick={onCloseDetails} type="button">Close</button>
          </div>
          {selectedRegionLoading ? <LoadingIndicator label="Loading region details" /> : null}
          {selectedRegionError ? <ErrorState message={getErrorMessage(selectedRegionError)} /> : null}
          {selectedRegion ? (
            <dl className="structure-details">
              <div><dt>Name</dt><dd>{selectedRegion.name}</dd></div>
              <div><dt>Branches</dt><dd>{selectedRegion.branches?.length ?? 0}</dd></div>
              <div><dt>Supervisors</dt><dd>{selectedRegion.supervisors?.length ?? 0}</dd></div>
            </dl>
          ) : null}
        </section>
      ) : null}
    </div>
  )
}

function DepartmentsSection({
  departments,
  error,
  disabled,
  form,
  members,
  membersError,
  onChangeForm,
  onCloseForm,
  onSubmit,
  onEdit,
  onDeactivate,
  onRetry,
}: {
  departments: Department[]
  error: unknown
  disabled: boolean
  form: DepartmentForm | null
  members: Member[]
  membersError: unknown
  onChangeForm: (form: DepartmentForm | null) => void
  onCloseForm: () => void
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
  onEdit: (department: Department) => void
  onDeactivate: (department: Department) => void
  onRetry: () => void
}) {
  const { user } = useTenantAuth()
  const role = typeof user?.role === 'string' ? user.role : ''
  const canManage = ['super_admin', 'fellowship_admin'].includes(role)
  const canDeactivate = role === 'super_admin'
  if (error) return <InlineQueryError error={error} onRetry={onRetry} />
  return (
    <div className="structure-stack">
      {membersError ? (
        <div className="structure-context structure-context--muted">
          Member records could not be loaded; department leaders cannot be selected right now.
        </div>
      ) : null}
      {form && canManage ? (
        <form className="card card--padded structure-form" onSubmit={onSubmit}>
          <div className="structure-section-heading">
            <h2>{form.id ? 'Edit department' : 'Create department'}</h2>
            <button className="button button--ghost button--small" onClick={onCloseForm} type="button">Cancel</button>
          </div>
          <div className="structure-form-grid">
            <Field label="Department name">
              <input
                className="form-control__input"
                onChange={(event) => onChangeForm({ ...form, name: event.target.value })}
                required
                value={form.name}
              />
            </Field>
            <Field label="Description">
              <input
                className="form-control__input"
                onChange={(event) => onChangeForm({ ...form, description: event.target.value })}
                value={form.description}
              />
            </Field>
            <Field label="Department leader">
              <select
                className="form-control__input"
                disabled={Boolean(membersError)}
                onChange={(event) => onChangeForm({ ...form, leader_id: event.target.value })}
                value={form.leader_id}
              >
                <option value="">No leader assigned</option>
                {members.map((member) => (
                  <option key={member.member_id} value={member.member_id}>
                    {[member.first_name, member.last_name].filter(Boolean).join(' ') || member.email || member.member_id}
                  </option>
                ))}
              </select>
              <small>Uses an existing organization member; it does not create an account.</small>
            </Field>
            <Field label="Status">
              <select
                className="form-control__input"
                onChange={(event) => onChangeForm({ ...form, status: event.target.value })}
                value={form.status}
              >
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </Field>
          </div>
          <Button disabled={disabled} type="submit">{disabled ? 'Saving…' : 'Save department'}</Button>
        </form>
      ) : null}
      {departments.length ? (
        <div className="table-scroll">
          <table className="table structure-table">
            <thead>
              <tr><th scope="col">Department</th><th scope="col">Leader</th><th scope="col">Status</th><th scope="col">Actions</th></tr>
            </thead>
            <tbody>
              {departments.map((department) => {
                const leaderId = department.leader_id ?? department.leader_member_id
                const leader = members.find((member) => member.member_id === leaderId)
                return (
                  <tr key={department.department_id}>
                    <td><strong>{department.name}</strong><small>{display(department.description, 'No description')}</small></td>
                    <td>{leader ? [leader.first_name, leader.last_name].filter(Boolean).join(' ') : 'Not assigned'}</td>
                    <td><Badge className={department.status === 'inactive' ? 'badge--neutral' : undefined}>{department.status || 'active'}</Badge></td>
                    <td>
                      <div className="structure-actions">
                        {canManage ? <Button onClick={() => onEdit(department)} type="button" variant="ghost">Edit</Button> : null}
                        {canDeactivate && department.status !== 'inactive' ? (
                          <Button onClick={() => onDeactivate(department)} type="button" variant="danger">Deactivate</Button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <EmptyState title="No departments found" description="No department records were returned by the API." />
      )}
    </div>
  )
}

function LeadershipSection({
  branches,
  branchQueries,
  canAssign,
  canAssignRegions,
  departments,
  members,
  membersError,
  onAssignBranch,
  onRemoveBranch,
  onAssignRegion,
  onRemoveRegion,
  onSelectBranchUser,
  onSelectRegionUser,
  selectedUserByBranch,
  selectedUserByRegion,
  regions,
  regionQueries,
}: {
  branches: Branch[]
  branchQueries: { data?: Record<string, unknown>[]; isLoading: boolean; error: unknown }[]
  canAssign: boolean
  canAssignRegions: boolean
  departments: Department[]
  members: Member[]
  membersError: unknown
  onAssignBranch: (branchId: string, userId: string) => void
  onRemoveBranch: (branchId: string, userId: string) => void
  onAssignRegion: (regionId: string, userId: string) => void
  onRemoveRegion: (regionId: string, userId: string) => void
  onSelectBranchUser: (branchId: string, userId: string) => void
  onSelectRegionUser: (regionId: string, userId: string) => void
  selectedUserByBranch: Record<string, string>
  selectedUserByRegion: Record<string, string>
  regions: Region[]
  regionQueries: { data?: Record<string, unknown>[]; isLoading: boolean; error: unknown }[]
}) {
  const departmentsByLeader = departments.filter((department) => department.leader_id || department.leader_member_id)
  const branchAssignments = branches.map((branch, index) => ({
    branch,
    query: branchQueries[index],
  }))
  const regionAssignments = regions.map((region, index) => ({
    region,
    query: regionQueries[index],
  }))
  return (
    <div className="structure-stack">
      {membersError ? (
        <ErrorState message="Member data is unavailable. Leadership assignments require existing tenant accounts and cannot be changed." />
      ) : null}
      <section className="card card--padded">
        <div className="structure-section-heading">
          <div><h2>Department leaders</h2><p>Leaders are existing members linked by the department record.</p></div>
          <Badge>{departmentsByLeader.length} assignments</Badge>
        </div>
        {departmentsByLeader.length ? (
          <ul className="structure-assignment-list">
            {departmentsByLeader.map((department) => {
              const leaderId = department.leader_id ?? department.leader_member_id
              const member = members.find((item) => item.member_id === leaderId)
              return <li key={department.department_id}><strong>{department.name}</strong><span>{member ? [member.first_name, member.last_name].filter(Boolean).join(' ') : 'Member details unavailable'}</span></li>
            })}
          </ul>
        ) : <p className="structure-muted">The API returned no department leader assignments.</p>}
      </section>
      <section className="card card--padded">
        <div className="structure-section-heading">
          <div><h2>Branch leadership</h2><p>Assignments use existing tenant user accounts.</p></div>
        </div>
        <div className="structure-card-grid">
          {branchAssignments.map(({ branch, query }) => (
            <article className="structure-assignment-card" key={branch.branch_id}>
              <h3>{branch.name}</h3>
              {query?.isLoading ? <LoadingIndicator label={`Loading ${branch.name} leadership`} /> : null}
              {query?.error ? <p className="structure-error-text">{getErrorMessage(query.error)}</p> : null}
              <ul className="structure-assigned-list">
                {(query?.data ?? []).map((person) => {
                  const userId = String(person.user_id ?? '')
                  return (
                    <li key={userId}>
                      <span>{personName(person)} <small>{display(person.scope, 'member')}</small></span>
                      {canAssign ? (
                        <button className="button button--ghost button--small" onClick={() => onRemoveBranch(branch.branch_id, userId)} type="button">Remove</button>
                      ) : null}
                    </li>
                  )
                })}
              </ul>
              {canAssignRegions && !membersError ? (
                <div className="structure-association">
                  <select
                    aria-label={`Select an existing user for ${branch.name}`}
                    className="form-control__input"
                    onChange={(event) => onSelectBranchUser(branch.branch_id, event.target.value)}
                    value={selectedUserByBranch[branch.branch_id] ?? ''}
                  >
                    <option value="">Select a linked member</option>
                    {members.map((member) => (
                      <option key={member.user_id} value={member.user_id ?? ''}>
                        {[member.first_name, member.last_name].filter(Boolean).join(' ') || member.email || member.user_id}
                      </option>
                    ))}
                  </select>
                  <Button
                    disabled={!selectedUserByBranch[branch.branch_id]}
                    onClick={() => {
                      const userId = selectedUserByBranch[branch.branch_id]
                      if (userId) onAssignBranch(branch.branch_id, userId)
                    }}
                    type="button"
                    variant="secondary"
                  >
                    Assign manager
                  </Button>
                </div>
              ) : null}
            </article>
          ))}
          {!branchAssignments.length ? <p className="structure-muted">No branches are available in your account scope.</p> : null}
        </div>
      </section>
      <section className="card card--padded">
        <div className="structure-section-heading">
          <div><h2>Regional supervisors</h2><p>Only linked tenant user IDs are sent to the supervisor endpoint.</p></div>
        </div>
        <div className="structure-card-grid">
          {regionAssignments.map(({ region, query }) => (
            <article className="structure-assignment-card" key={region.region_id}>
              <h3>{region.name}</h3>
              {query?.isLoading ? <LoadingIndicator label={`Loading ${region.name} supervisors`} /> : null}
              {query?.error ? <p className="structure-error-text">{getErrorMessage(query.error)}</p> : null}
              <ul className="structure-assigned-list">
                {(query?.data ?? []).map((person, index) => {
                  const userId = String(person.user_id ?? '')
                  return (
                    <li key={userId || index}>
                      <span>{personName(person)} <small>{display(person.role, 'regional supervisor')}</small></span>
                      {canAssignRegions ? (
                        <button className="button button--ghost button--small" onClick={() => onRemoveRegion(region.region_id, userId)} type="button">Remove</button>
                      ) : null}
                    </li>
                  )
                })}
              </ul>
              {canAssignRegions && !membersError ? (
                <div className="structure-association">
                  <select
                    aria-label={`Select an existing user for ${region.name}`}
                    className="form-control__input"
                    onChange={(event) => onSelectRegionUser(region.region_id, event.target.value)}
                    value={selectedUserByRegion[region.region_id] ?? ''}
                  >
                    <option value="">Select a linked member</option>
                    {members.map((member) => (
                      <option key={member.user_id} value={member.user_id ?? ''}>
                        {[member.first_name, member.last_name].filter(Boolean).join(' ') || member.email || member.user_id}
                      </option>
                    ))}
                  </select>
                  <Button
                    disabled={!selectedUserByRegion[region.region_id]}
                    onClick={() => {
                      const userId = selectedUserByRegion[region.region_id]
                      if (userId) onAssignRegion(region.region_id, userId)
                    }}
                    type="button"
                    variant="secondary"
                  >
                    Assign supervisor
                  </Button>
                </div>
              ) : null}
            </article>
          ))}
          {!regionAssignments.length ? <p className="structure-muted">No regions are available in your account scope.</p> : null}
        </div>
      </section>
    </div>
  )
}
