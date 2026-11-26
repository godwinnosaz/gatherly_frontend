import { ArrowLeft, ArrowRight, Plus, Trash2 } from 'lucide-react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useRef, useState, type FormEvent } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { z } from 'zod'
import { ApiError } from '../../shared/api/api-error'
import { useTenantAuth } from '../../shared/auth/AuthProviders'
import { Button } from '../../shared/components/Button'
import { ErrorState, LoadingIndicator } from '../../shared/components/Feedback'
import { Input } from '../../shared/components/FormControls'
import { PageHeader } from '../../shared/components/PageHeader'
import { DashboardPage } from '../dashboard/DashboardPage'
import {
  completeOnboarding,
  getOnboardingStatus,
  initializeDepartments,
  onboardingStatusQueryKey,
  updateOrganizationDetails,
  type OrganizationDetails,
} from './onboarding-api'
import './onboarding.css'

const organizationSchema = z.object({
  name: z.string().trim().min(2, 'Enter your organization name').max(255),
  organization_type: z.string().trim().min(2, 'Enter your organization type').max(100),
  denomination: z.string().trim().max(150),
  location: z.string().trim().max(255),
  contact_email: z
    .string()
    .trim()
    .max(255, 'Contact email must be 255 characters or fewer')
    .pipe(z.union([z.literal(''), z.string().email('Enter a valid contact email address')])),
  contact_phone: z.string().trim().max(50),
  website: z
    .string()
    .trim()
    .max(255, 'Website must be 255 characters or fewer')
    .pipe(z.union([z.literal(''), z.string().url('Enter a valid website URL')])),
})

const organizationFields = [
  'name',
  'organization_type',
  'denomination',
  'location',
  'contact_email',
  'contact_phone',
  'website',
] as const

type OrganizationField = (typeof organizationFields)[number]
type OrganizationErrors = Partial<Record<OrganizationField, string>>

const stepNames = ['Organization', 'Departments', 'Review']

function getErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.statusCode === null) {
      return 'Could not reach the Gatherly API. Check your connection and try again.'
    }
    return error.message
  }
  return error instanceof Error ? error.message : 'Onboarding could not be completed.'
}

function getProfileValue(value: unknown, key: string): string {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return ''
  }
  const entry = (value as Record<string, unknown>)[key]
  return typeof entry === 'string' ? entry.trim() : ''
}

function getOrganizationProfile(user: unknown): unknown {
  if (user === null || typeof user !== 'object' || Array.isArray(user)) {
    return null
  }
  return (user as Record<string, unknown>).organization
}

function createInitialOrganization(user: unknown): OrganizationDetails {
  const profile = getOrganizationProfile(user)
  return {
    name: getProfileValue(profile, 'name'),
    organization_type: getProfileValue(profile, 'ministry_type'),
    denomination: getProfileValue(profile, 'denomination'),
    location: getProfileValue(profile, 'location'),
    contact_email: getProfileValue(profile, 'contact_email'),
    contact_phone: getProfileValue(profile, 'contact_phone'),
    website: getProfileValue(profile, 'website'),
  }
}

function StatusRequestError({
  error,
  onRetry,
}: {
  error: unknown
  onRetry: () => void
}) {
  return (
    <ErrorState
      title="Unable to load onboarding"
      message={getErrorMessage(error)}
      action={
        <Button onClick={onRetry} type="button" variant="secondary">
          Try again
        </Button>
      }
    />
  )
}

export function TenantWorkspaceDestination() {
  const statusQuery = useQuery({
    queryKey: onboardingStatusQueryKey,
    queryFn: getOnboardingStatus,
    retry: false,
    staleTime: 30_000,
  })

  if (statusQuery.isLoading) {
    return <LoadingIndicator label="Checking organization setup" />
  }
  if (statusQuery.isError || !statusQuery.data) {
    return (
      <StatusRequestError
        error={statusQuery.error}
        onRetry={() => void statusQuery.refetch()}
      />
    )
  }
  if (!statusQuery.data.completed) {
    return <Navigate to="/app/onboarding" replace />
  }

  return <DashboardPage />
}

export function OrganizationOnboardingPage() {
  const statusQuery = useQuery({
    queryKey: onboardingStatusQueryKey,
    queryFn: getOnboardingStatus,
    retry: false,
    staleTime: 30_000,
  })

  if (statusQuery.isLoading) {
    return <LoadingIndicator label="Loading organization setup" />
  }
  if (statusQuery.isError || !statusQuery.data) {
    return (
      <StatusRequestError
        error={statusQuery.error}
        onRetry={() => void statusQuery.refetch()}
      />
    )
  }
  if (statusQuery.data.completed) {
    return <Navigate to="/app" replace />
  }

  return (
    <OrganizationOnboardingWizard
      initialStep={statusQuery.data.onboardingStep >= 2 ? 1 : 0}
    />
  )
}

function OrganizationOnboardingWizard({ initialStep }: { initialStep: number }) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { user } = useTenantAuth()
  const [activeStep, setActiveStep] = useState(initialStep)
  const [organization, setOrganization] = useState(() => createInitialOrganization(user))
  const [organizationErrors, setOrganizationErrors] = useState<OrganizationErrors>({})
  const [departmentDraft, setDepartmentDraft] = useState('')
  const [departments, setDepartments] = useState<string[]>([])
  const [departmentError, setDepartmentError] = useState<string | null>(null)
  const [requestError, setRequestError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const submissionLock = useRef(false)

  function updateOrganization(field: OrganizationField, value: string) {
    setOrganization((current) => ({ ...current, [field]: value }))
    setOrganizationErrors((current) => {
      if (!current[field]) {
        return current
      }
      const next = { ...current }
      delete next[field]
      return next
    })
    setRequestError(null)
  }

  function validateOrganization(): OrganizationDetails | null {
    const result = organizationSchema.safeParse(organization)
    if (!result.success) {
      const nextErrors: OrganizationErrors = {}
      for (const issue of result.error.issues) {
        const field = organizationFields.find((candidate) => candidate === issue.path[0])
        if (field && !nextErrors[field]) {
          nextErrors[field] = issue.message
        }
      }
      setOrganizationErrors(nextErrors)
      return null
    }
    setOrganizationErrors({})
    return result.data
  }

  function addDepartment() {
    const name = departmentDraft.trim()
    if (!name) {
      setDepartmentError('Enter a department name or continue without one.')
      return
    }
    if (name.length > 150) {
      setDepartmentError('Department names must be 150 characters or fewer.')
      return
    }
    if (departments.some((department) => department.toLowerCase() === name.toLowerCase())) {
      setDepartmentError('That department has already been added.')
      return
    }
    setDepartments((current) => [...current, name])
    setDepartmentDraft('')
    setDepartmentError(null)
    setRequestError(null)
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setRequestError(null)

    if (activeStep === 0) {
      const validatedOrganization = validateOrganization()
      if (!validatedOrganization) {
        return
      }
      setOrganization(validatedOrganization)
      setActiveStep(1)
      return
    }

    if (activeStep === 1) {
      if (departmentDraft.trim()) {
        setDepartmentError('Add this department or clear the field before continuing.')
        return
      }
      setActiveStep(2)
      return
    }

    if (submissionLock.current) {
      return
    }
    const validatedOrganization = validateOrganization()
    if (!validatedOrganization) {
      setActiveStep(0)
      return
    }

    submissionLock.current = true
    setIsSubmitting(true)
    try {
      await updateOrganizationDetails(validatedOrganization)
      if (departments.length > 0) {
        await initializeDepartments(departments)
      }
      await completeOnboarding()
      const confirmedStatus = await getOnboardingStatus()
      queryClient.setQueryData(onboardingStatusQueryKey, confirmedStatus)
      if (!confirmedStatus.completed) {
        throw new Error('The API has not confirmed that organization setup is complete.')
      }
      navigate('/app', { replace: true })
    } catch (error) {
      setRequestError(getErrorMessage(error))
    } finally {
      submissionLock.current = false
      setIsSubmitting(false)
    }
  }

  function removeDepartment(name: string) {
    setDepartments((current) => current.filter((department) => department !== name))
    setRequestError(null)
  }

  const ownerName = getProfileValue(user, 'name')
  const ownerEmail = getProfileValue(user, 'email')

  return (
    <section className="onboarding-page">
      <PageHeader
        title="Set up your organization"
        description="A few details will help tailor your Gatherly workspace."
      />

      <section aria-label="Organization onboarding" className="onboarding-card">
        <ol aria-label="Onboarding progress" className="onboarding-steps">
          {stepNames.map((name, index) => (
            <li
              aria-current={activeStep === index ? 'step' : undefined}
              className="onboarding-steps__item"
              data-complete={activeStep > index}
              data-current={activeStep === index}
              key={name}
            >
              <span className="onboarding-steps__number">{index + 1}</span>
              <span>{name}</span>
            </li>
          ))}
        </ol>

        <form className="onboarding-form" noValidate onSubmit={handleSubmit}>
          {activeStep === 0 ? (
            <div className="onboarding-step-content">
              <div>
                <h2>Organization information</h2>
                <p>Enter the basic identity and contact details for your organization.</p>
              </div>
              <div className="onboarding-form-grid">
                <Input
                  autoComplete="organization"
                  error={organizationErrors.name}
                  id="organization-name"
                  label="Organization name"
                  maxLength={255}
                  onChange={(event) => updateOrganization('name', event.target.value)}
                  required
                  value={organization.name}
                />
                <Input
                  error={organizationErrors.organization_type}
                  id="organization-type"
                  label="Organization type"
                  maxLength={100}
                  onChange={(event) => updateOrganization('organization_type', event.target.value)}
                  placeholder="For example, church or ministry"
                  required
                  value={organization.organization_type}
                />
                <Input
                  error={organizationErrors.denomination}
                  id="organization-denomination"
                  label="Denomination or classification"
                  maxLength={150}
                  onChange={(event) => updateOrganization('denomination', event.target.value)}
                  value={organization.denomination}
                />
                <Input
                  error={organizationErrors.location}
                  id="organization-location"
                  label="Location or address"
                  maxLength={255}
                  onChange={(event) => updateOrganization('location', event.target.value)}
                  value={organization.location}
                />
                <Input
                  autoComplete="email"
                  error={organizationErrors.contact_email}
                  id="organization-contact-email"
                  label="Organization contact email"
                  onChange={(event) => updateOrganization('contact_email', event.target.value)}
                  type="email"
                  value={organization.contact_email}
                />
                <Input
                  autoComplete="tel"
                  error={organizationErrors.contact_phone}
                  id="organization-contact-phone"
                  label="Organization contact phone"
                  maxLength={50}
                  onChange={(event) => updateOrganization('contact_phone', event.target.value)}
                  type="tel"
                  value={organization.contact_phone}
                />
                <Input
                  autoComplete="url"
                  error={organizationErrors.website}
                  id="organization-website"
                  label="Website"
                  onChange={(event) => updateOrganization('website', event.target.value)}
                  placeholder="https://example.org"
                  type="url"
                  value={organization.website}
                />
              </div>
            </div>
          ) : null}

          {activeStep === 1 ? (
            <div className="onboarding-step-content">
              <div>
                <h2>Initial departments</h2>
                <p>
                  Add departments now, or skip this step and configure them later. Department
                  names are optional.
                </p>
              </div>
              <div className="onboarding-department-entry">
                <Input
                  error={departmentError ?? undefined}
                  id="department-name"
                  label="Department name"
                  maxLength={150}
                  onChange={(event) => {
                    setDepartmentDraft(event.target.value)
                    setDepartmentError(null)
                  }}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault()
                      addDepartment()
                    }
                  }}
                  value={departmentDraft}
                />
                <Button
                  aria-label="Add department"
                  className="onboarding-add-button"
                  onClick={addDepartment}
                  type="button"
                  variant="secondary"
                >
                  <Plus aria-hidden="true" size={17} />
                  Add
                </Button>
              </div>
              {departments.length > 0 ? (
                <ul aria-label="Initial departments" className="onboarding-department-list">
                  {departments.map((department) => (
                    <li key={department}>
                      <span>{department}</span>
                      <Button
                        aria-label={`Remove ${department}`}
                        onClick={() => removeDepartment(department)}
                        size="small"
                        type="button"
                        variant="ghost"
                      >
                        <Trash2 aria-hidden="true" size={16} />
                      </Button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="onboarding-muted">No initial departments added.</p>
              )}
            </div>
          ) : null}

          {activeStep === 2 ? (
            <div className="onboarding-step-content">
              <div>
                <h2>Review and finish</h2>
                <p>Confirm the information before completing organization setup.</p>
              </div>
              <section aria-labelledby="review-organization-heading" className="onboarding-review">
                <h3 id="review-organization-heading">Organization</h3>
                <dl className="onboarding-review-grid">
                  <ReviewItem label="Name" value={organization.name} />
                  <ReviewItem label="Type" value={organization.organization_type} />
                  <ReviewItem label="Denomination or classification" value={organization.denomination} />
                  <ReviewItem label="Location or address" value={organization.location} />
                  <ReviewItem label="Contact email" value={organization.contact_email} />
                  <ReviewItem label="Contact phone" value={organization.contact_phone} />
                  <ReviewItem label="Website" value={organization.website} />
                </dl>
              </section>
              <section aria-labelledby="review-admin-heading" className="onboarding-review">
                <h3 id="review-admin-heading">Primary administrator account</h3>
                <dl className="onboarding-review-grid">
                  <ReviewItem label="Name" value={ownerName} />
                  <ReviewItem label="Sign-in email" value={ownerEmail} />
                </dl>
                <p className="onboarding-muted">
                  This is the account currently signed in. Administrator details are not editable
                  in this setup flow.
                </p>
              </section>
              <section aria-labelledby="review-departments-heading" className="onboarding-review">
                <h3 id="review-departments-heading">Initial departments</h3>
                {departments.length > 0 ? (
                  <ul className="onboarding-review-list">
                    {departments.map((department) => <li key={department}>{department}</li>)}
                  </ul>
                ) : (
                  <p className="onboarding-muted">No initial departments selected.</p>
                )}
              </section>
            </div>
          ) : null}

          {requestError ? (
            <div className="onboarding-error" role="alert">
              {requestError}
            </div>
          ) : null}

          <div className="onboarding-actions">
            {activeStep > 0 ? (
              <Button
                disabled={isSubmitting}
                onClick={() => {
                  setRequestError(null)
                  setActiveStep((current) => current - 1)
                }}
                type="button"
                variant="secondary"
              >
                <ArrowLeft aria-hidden="true" size={17} />
                Previous
              </Button>
            ) : <span />}
            <Button disabled={isSubmitting} type="submit">
              {isSubmitting ? (
                'Completing setup…'
              ) : activeStep === 2 ? (
                'Complete setup'
              ) : (
                <>
                  Continue
                  <ArrowRight aria-hidden="true" size={17} />
                </>
              )}
            </Button>
          </div>
        </form>
      </section>
    </section>
  )
}

function ReviewItem({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{value || 'Not provided'}</dd>
    </div>
  )
}
