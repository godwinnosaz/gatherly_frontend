import { zodResolver } from '@hookform/resolvers/zod'
import { ArrowRight, Layers3, ShieldCheck, UsersRound } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { z } from 'zod'
import {
  getPlatformProfile,
  getTenantProfile,
  loginPlatform,
  loginTenant,
  registerTenant,
} from '../auth-api'
import { usePlatformAuth, useTenantAuth } from '../../../shared/auth/AuthProviders'
import { ApiError } from '../../../shared/api/api-error'
import { Button } from '../../../shared/components/Button'
import { Input } from '../../../shared/components/FormControls'
import { ThemeSwitcher } from '../../../shared/components/ThemeSwitcher'
const loginFormSchema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
  password: z.string().min(1, 'Enter your password'),
  organization_name: z.string().optional(),
})
const registrationFormSchema = loginFormSchema.superRefine((values, context) => {
  if (values.password.length < 12) {
    context.addIssue({
      code: 'custom',
      path: ['password'],
      message: 'Use at least 12 characters for your password',
    })
  }
  if ((values.organization_name ?? '').trim().length < 2) {
    context.addIssue({
      code: 'custom',
      path: ['organization_name'],
      message: 'Enter your organization name',
    })
  }
})
type AuthFormValues = z.infer<typeof loginFormSchema>
interface AuthPageProps {
  scope: 'tenant' | 'platform'
  mode?: 'login' | 'register'
}
function getErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.statusCode === null) {
      return 'Could not reach the Gatherly API. Check your connection and try again.'
    }
    return error.message
  }
  return error instanceof Error ? error.message : 'Sign-in could not be completed.'
}
function getProfileUser(scope: 'tenant' | 'platform', profile: unknown): Record<string, unknown> {
  if (profile === null || typeof profile !== 'object' || Array.isArray(profile)) {
    throw new Error('The API returned an invalid user profile.')
  }
  const record = profile as Record<string, unknown>
  const user = scope === 'tenant' ? record.user : record
  if (user === null || typeof user !== 'object' || Array.isArray(user)) {
    throw new Error('The API response did not include a user profile.')
  }
  const userProfile = user as Record<string, unknown>
  if (scope !== 'tenant') {
    return userProfile
  }
  // Keep the server-resolved role context alongside the identity. The role
  // assignment and permissions, not a legacy user.role field, drive the workspace.
  return {
    ...userProfile,
    organization: record.organization ?? record.tenant ?? null,
    role: record.role ?? userProfile.role,
    roles: Array.isArray(record.roles) ? record.roles : [],
    active_assignment:
      record.active_assignment !== null && typeof record.active_assignment === 'object'
        ? record.active_assignment
        : null,
    permissions: Array.isArray(record.permissions) ? record.permissions : [],
    subscription: record.subscription ?? null,
  }
}
export function AuthPage({ scope, mode = 'login' }: AuthPageProps) {
  const navigate = useNavigate()
  const location = useLocation()
  const tenantAuth = useTenantAuth()
  const platformAuth = usePlatformAuth()
  const auth = scope === 'tenant' ? tenantAuth : platformAuth
  const [requestError, setRequestError] = useState<string | null>(null)
  const isRegistration = scope === 'tenant' && mode === 'register'
  const {
    formState: { errors, isSubmitting },
    handleSubmit,
    register,
  } = useForm<AuthFormValues>({
    resolver: zodResolver(isRegistration ? registrationFormSchema : loginFormSchema),
    defaultValues: { email: '', password: '', organization_name: undefined },
  })
  const destination = scope === 'platform' ? '/platform' : '/app'
  async function onSubmit(values: AuthFormValues) {
    setRequestError(null)
    try {
      if (isRegistration) {
        await registerTenant(values.email, values.password, values.organization_name?.trim() ?? '')
        navigate('/login', { replace: true, state: { registrationAccepted: true } })
        return
      }
      const session =
        scope === 'tenant'
          ? await loginTenant(values.email, values.password)
          : await loginPlatform(values.email, values.password)
      auth.setAccessToken(session.accessToken)
      try {
        const profile =
          scope === 'tenant' ? await getTenantProfile() : await getPlatformProfile()
        auth.setUser(getProfileUser(scope, profile))
      } catch (profileError) {
        auth.clearSession()
        throw profileError
      }
      const requestedPath = location.state?.from
      const correctScopePath =
        typeof requestedPath === 'string' &&
        (scope === 'tenant' ? requestedPath.startsWith('/app') : requestedPath.startsWith('/platform'))
      navigate(correctScopePath ? requestedPath : destination, { replace: true })
    } catch (error) {
      setRequestError(getErrorMessage(error))
    }
  }
  return (
    <section className={`auth-page auth-page--${scope}`}>
      <aside aria-label="About Gatherly" className="auth-story">
        <Link aria-label="Gatherly home" className="auth-story__brand" to="/">
          <img alt="" src="/brand/gatherly-logo.png" />
          <span>Gatherly</span>
        </Link>
        <div className="auth-story__content">
          <span className="auth-story__eyebrow">
            {scope === 'platform' ? 'INTERNAL ADMINISTRATION' : 'COMMUNITY, CONNECTED'}
          </span>
          <h2>
            {scope === 'platform'
              ? 'A clearer view of the platform behind every community.'
              : isRegistration
                ? 'Build a stronger foundation for your community.'
                : 'Bring the work of your community into one place.'}
          </h2>
          <p>
            {scope === 'platform'
              ? 'A secure workspace for authorized Gatherly platform administrators.'
              : 'Keep your people, activities and organization moving together with Gatherly.'}
          </p>
          <div className="auth-story__points">
            <span><ShieldCheck size={17} /> {scope === 'platform' ? 'Restricted administrator access' : 'Your organization, your workspace'}</span>
            <span><UsersRound size={17} /> {scope === 'platform' ? 'Platform-wide oversight' : 'People and teams in sync'}</span>
            <span><Layers3 size={17} /> {scope === 'platform' ? 'Centralized platform operations' : 'Branches and activities organized'}</span>
          </div>
        </div>
        <span className="auth-story__footer">Helping communities stay connected and organized.</span>
      </aside>
      <div className="auth-page__main">
        <div className="auth-page__toolbar">
          <Link aria-label="Gatherly home" className="public-brand auth-page__brand" to="/">
            <img alt="" className="brand-mark" src="/brand/gatherly-logo.png" />
            <span>Gatherly</span>
          </Link>
          <ThemeSwitcher />
        </div>
        <div className="auth-card">
        <div className="auth-card__eyebrow">
          {scope === 'platform' ? <ShieldCheck aria-hidden="true" size={16} /> : null}
          {scope === 'platform' ? 'Platform administration' : 'Your organization workspace'}
        </div>
        <h1>{isRegistration ? 'Create your organization' : scope === 'platform' ? 'Platform sign-in' : 'Welcome back'}</h1>
        <p className="auth-card__description">
          {isRegistration
            ? 'Set up your Gatherly organization account.'
            : scope === 'platform'
              ? 'Sign in with your platform administrator account.'
              : 'Sign in to continue to your Gatherly workspace.'}
        </p>
        {!isRegistration && location.state?.registrationAccepted === true ? (
          <div className="auth-form__notice" role="status">
            If registration can be completed, sign in with those details.
          </div>
        ) : null}
        {!isRegistration && typeof location.state?.logoutWarning === 'string' ? (
          <div className="auth-form__notice" role="alert">
            {location.state.logoutWarning}
          </div>
        ) : null}
        <form className="auth-form" noValidate onSubmit={handleSubmit(onSubmit)}>
          {isRegistration ? (
            <Input
              autoComplete="organization"
              error={errors.organization_name?.message}
              id="organization_name"
              label="Organization name"
              {...register('organization_name')}
            />
          ) : null}
          <Input
            autoComplete="email"
            error={errors.email?.message}
            id="email"
            label="Email address"
            type="email"
            {...register('email')}
          />
          <Input
            autoComplete={isRegistration ? 'new-password' : 'current-password'}
            error={errors.password?.message}
            id="password"
            label="Password"
            type="password"
            {...register('password')}
          />
          {requestError ? (
            <div className="auth-form__error" role="alert">
              {requestError}
            </div>
          ) : null}
          <Button className="auth-form__submit" disabled={isSubmitting} type="submit">
            {isSubmitting ? 'Please wait…' : isRegistration ? 'Create organization' : 'Sign in'}
            {!isSubmitting ? <ArrowRight aria-hidden="true" size={17} /> : null}
          </Button>
        </form>
        {scope === 'tenant' ? (
          <p className="auth-card__switch">
            {isRegistration ? 'Already have an account?' : 'New to Gatherly?'}{' '}
            <Link to={isRegistration ? '/login' : '/register'}>
              {isRegistration ? 'Sign in' : 'Create an organization'}
            </Link>
          </p>
        ) : null}
        </div>
      </div>
    </section>
  )
}
