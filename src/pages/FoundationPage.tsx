import { CheckCircle2 } from 'lucide-react'
import { EmptyState } from '../shared/components/Feedback'
import { Badge } from '../shared/components/Badge'
import { PageHeader } from '../shared/components/PageHeader'

interface FoundationPageProps {
  scope: 'tenant' | 'platform'
}

export function FoundationPage({ scope }: FoundationPageProps) {
  const label = scope === 'platform' ? 'Platform administration' : 'Tenant workspace'

  return (
    <>
      <PageHeader
        title={label}
        description="The shared application shell is in place; no business data is loaded here."
      />
      <EmptyState
        title="Foundation ready"
        description="This area is reserved for verified Gatherly features. No sample statistics or placeholder records are shown."
        action={
          <Badge>
            <CheckCircle2 aria-hidden="true" size={14} />
            Ready for verified modules
          </Badge>
        }
      />
    </>
  )
}
