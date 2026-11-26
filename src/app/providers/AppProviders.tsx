import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useState, type PropsWithChildren } from 'react'
import { PlatformAuthProvider, TenantAuthProvider } from '../../shared/auth/AuthProviders'
import { ThemeProvider } from '../../shared/theme/ThemeProvider'

export function AppProviders({ children }: PropsWithChildren) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            retry: 1,
            refetchOnWindowFocus: false,
          },
        },
      }),
  )

  return (
    <QueryClientProvider client={queryClient}>
      <TenantAuthProvider>
        <PlatformAuthProvider>
          <ThemeProvider>{children}</ThemeProvider>
        </PlatformAuthProvider>
      </TenantAuthProvider>
    </QueryClientProvider>
  )
}
