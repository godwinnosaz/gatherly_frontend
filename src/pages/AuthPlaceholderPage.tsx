import { Link, useLocation } from 'react-router-dom'
import { PageHeader } from '../shared/components/PageHeader'

interface AuthPlaceholderPageProps {
  scope: 'tenant' | 'platform'
}

export function AuthPlaceholderPage({ scope }: AuthPlaceholderPageProps) {
  const location = useLocation()
  const destination = scope === 'platform' ? '/platform' : '/app'

  return (
    <section className="public-card">
      <PageHeader
        title={scope === 'platform' ? 'Platform sign-in' : 'Sign in to Gatherly'}
        description="Authentication screens are intentionally not part of this foundation phase."
      />
      <p>
        The protected route requested was <code>{String(location.state?.from ?? destination)}</code>.
        No sign-in request has been sent.
      </p>
      <div className="public-actions">
        <Link className="button button--secondary" to="/">
          Return to welcome
        </Link>
      </div>
    </section>
  )
}
