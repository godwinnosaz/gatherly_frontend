import { lazy, Suspense } from 'react'
import { LoadingIndicator } from '../shared/components/Feedback'

const AuthPage = lazy(() =>
  import('../features/auth/pages/AuthPage').then((module) => ({ default: module.AuthPage })),
)

interface AuthPageRouteProps {
  scope: 'tenant' | 'platform'
  mode?: 'login' | 'register'
}

export function AuthPageRoute({ mode, scope }: AuthPageRouteProps) {
  return (
    <Suspense fallback={<LoadingIndicator label="Loading sign-in" />}>
      <AuthPage mode={mode} scope={scope} />
    </Suspense>
  )
}
