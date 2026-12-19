import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '../../shared/components/Button'
import { Input } from '../../shared/components/FormControls'
import { apiBaseUrl } from '../../shared/api/api-client'
import './platform-owner-setup.css'

const SETUP_ENDPOINT =
  import.meta.env.VITE_PLATFORM_OWNER_SETUP_URL?.trim() || `${apiBaseUrl}/platform/initialSetup`

interface SetupResponse {
  status?: boolean
  message?: string
  account?: {
    email?: string
    role?: string
  }
  setup_locked?: boolean
  next_step?: string
}

export function PlatformOwnerSetupPage() {
  const [setupKey, setSetupKey] = useState('')
  const [password, setPassword] = useState('')
  const [passwordConfirm, setPasswordConfirm] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState<SetupResponse | null>(null)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    if (password.length < 14 || /\s/.test(password)) {
      setError('Use a password of at least 14 characters with no spaces.')
      return
    }
    if (password !== passwordConfirm) {
      setError('The password confirmation does not match.')
      return
    }

    setLoading(true)
    try {
      const response = await fetch(SETUP_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          setup_key: setupKey,
          password,
          password_confirm: passwordConfirm,
        }),
        credentials: 'include',
        cache: 'no-store',
      })
      const result = (await response.json()) as SetupResponse
      if (!response.ok || result.status !== true) {
        throw new Error(result.message || 'The Platform Owner setup could not be completed.')
      }
      setSuccess(result)
      setSetupKey('')
      setPassword('')
      setPasswordConfirm('')
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : 'A network error occurred. Please try again.',
      )
    } finally {
      setLoading(false)
    }
  }

  return (
    <section className="auth-page platform-owner-setup">
      <div className="auth-page__toolbar">
        <Link className="public-brand auth-page__brand" to="/">
          <img className="brand-mark" src="/brand/gatherly-logo.png" alt="" />
          <span>Gatherly</span>
        </Link>
        <span className="badge badge--warning">One-time setup</span>
      </div>

      <div className="auth-card">
        <div className="auth-card__eyebrow">SECURE PLATFORM INITIALIZATION</div>
        {success ? (
          <div className="platform-owner-setup__success" role="status">
            <h1>Platform Owner created</h1>
            <p>
              The first Platform Owner account has been created for{' '}
              <strong>{success.account?.email || 'osarogodwin17@gmail.com'}</strong>.
            </p>
            <p>
              {success.setup_locked
                ? 'Initial setup is now locked. The API will reject further first-owner setup attempts.'
                : 'The API should be checked to confirm that first-owner setup is locked.'}
            </p>
            <Link className="button button--primary" to="/platform/login">
              Continue to Platform sign in
            </Link>
          </div>
        ) : (
          <>
            <h1>Create the first Platform Owner</h1>
            <p className="auth-card__description">
              This one-time API setup is restricted to the first platform account. The account
              details are fixed; choose a strong password and enter the one-time setup key.
            </p>

            <div className="auth-form__notice">
              <strong>Account:</strong> Godwin Osaro<br />
              <strong>Email:</strong> osarogodwin17@gmail.com<br />
              <strong>Role:</strong> platform_owner
            </div>

            <form className="auth-form" onSubmit={handleSubmit}>
              <Input
                id="platform-owner-setup-key"
                label="One-time setup key"
                type="password"
                autoComplete="off"
                value={setupKey}
                onChange={(event) => setSetupKey(event.target.value)}
                required
              />
              <Input
                id="platform-owner-password"
                label="Create password"
                type="password"
                autoComplete="new-password"
                minLength={14}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
              />
              <Input
                id="platform-owner-password-confirm"
                label="Confirm password"
                type="password"
                autoComplete="new-password"
                minLength={14}
                value={passwordConfirm}
                onChange={(event) => setPasswordConfirm(event.target.value)}
                required
              />

              <p className="platform-owner-setup__hint">
                Use at least 14 characters without spaces. Your password is sent only over HTTPS
                and is never stored in this frontend.
              </p>

              {error ? <p className="auth-form__error" role="alert">{error}</p> : null}

              <Button className="auth-form__submit" type="submit" disabled={loading}>
                {loading ? 'Creating Platform Owner…' : 'Create Platform Owner'}
              </Button>
            </form>
          </>
        )}
      </div>
    </section>
  )
}
