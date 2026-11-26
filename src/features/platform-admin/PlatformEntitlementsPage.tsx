import { useMutation } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { Button } from '../../shared/components/Button'
import { ErrorState, LoadingIndicator } from '../../shared/components/Feedback'
import { Input } from '../../shared/components/FormControls'
import { PageHeader } from '../../shared/components/PageHeader'
import {
  hasPlatformPermission,
  setEnterpriseEntitlement,
  type EnterpriseEntitlementInput,
} from './platform-admin-api'
import { usePlatformProfile } from './use-platform-profile'

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'The enterprise entitlement could not be updated.'
}

export function PlatformEntitlementsPage() {
  const profileQuery = usePlatformProfile()
  const [tenantId, setTenantId] = useState('')
  const [branchLimit, setBranchLimit] = useState('')
  const [memberLimit, setMemberLimit] = useState('')
  const [notes, setNotes] = useState('')
  const [formError, setFormError] = useState<string | null>(null)
  const [confirmation, setConfirmation] = useState<EnterpriseEntitlementInput | null>(null)
  const [success, setSuccess] = useState<string | null>(null)

  const mutation = useMutation({
    mutationFn: setEnterpriseEntitlement,
    onSuccess: (result) => {
      setSuccess(
        `Enterprise entitlement updated for ${result.tenant_id}. The API reports ${result.plan_name} (${result.subscription_status}) and an effective allowance of ${result.effective_additional_branches} additional branches.`,
      )
      setConfirmation(null)
    },
  })

  if (profileQuery.isPending || profileQuery.isFetching) {
    return <LoadingIndicator label="Verifying platform administrator" />
  }

  if (profileQuery.isError || !profileQuery.data) {
    return (
      <ErrorState
        title="Unable to verify platform access"
        message={errorMessage(profileQuery.error)}
      />
    )
  }

  if (!hasPlatformPermission(profileQuery.data, 'platform.entitlements.manage')) {
    return (
      <ErrorState
        title="Platform permission required"
        message="This account does not have platform.entitlements.manage."
      />
    )
  }

  function prepareEntitlement(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError(null)
    setSuccess(null)

    const parsedBranchLimit = Number(branchLimit)
    const parsedMemberLimit = memberLimit === '' ? undefined : Number(memberLimit)
    if (!tenantId.trim()) {
      setFormError('Enter the target tenant ID.')
      return
    }
    if (!Number.isInteger(parsedBranchLimit) || parsedBranchLimit < 1) {
      setFormError('Additional branch allowance must be a whole number of at least 1.')
      return
    }
    if (parsedMemberLimit !== undefined && (!Number.isInteger(parsedMemberLimit) || parsedMemberLimit < 1)) {
      setFormError('Member limit must be a whole number of at least 1 when provided.')
      return
    }

    setConfirmation({
      tenant_id: tenantId.trim(),
      custom_additional_branch_limit: parsedBranchLimit,
      ...(parsedMemberLimit === undefined ? {} : { custom_member_limit: parsedMemberLimit }),
      ...(notes.trim() ? { notes: notes.trim() } : {}),
    })
  }

  function confirmEntitlement() {
    if (!confirmation || mutation.isPending) return
    mutation.mutate(confirmation)
  }

  return (
    <div className="platform-admin-page">
      <PageHeader
        title="Enterprise entitlements"
        description="Grant or update a custom enterprise allowance using the platform-authorized billing endpoint."
      />

      <section className="card card--padded" aria-label="Custom enterprise entitlement">
        <h2>Grant custom enterprise allowance</h2>
        <p className="settings-note">
          This action updates the target organization&apos;s custom branch allowance and optional member limit. It does not initiate a payment. There is no platform tenant directory or entitlement-read endpoint in the verified API, so provide the exact tenant ID from an approved source.
        </p>
        <form onSubmit={prepareEntitlement}>
          <div className="settings-form-grid">
            <Input
              id="enterprise-tenant-id"
              label="Tenant ID"
              onChange={(event) => setTenantId(event.target.value)}
              value={tenantId}
            />
            <Input
              id="enterprise-branch-limit"
              label="Custom additional branch limit"
              min={1}
              onChange={(event) => setBranchLimit(event.target.value)}
              type="number"
              value={branchLimit}
            />
            <Input
              id="enterprise-member-limit"
              label="Custom member limit (optional)"
              min={1}
              onChange={(event) => setMemberLimit(event.target.value)}
              type="number"
              value={memberLimit}
            />
            <Input
              id="enterprise-notes"
              label="Approval notes (optional)"
              onChange={(event) => setNotes(event.target.value)}
              value={notes}
            />
          </div>
          {formError ? <p className="form-control__error" role="alert">{formError}</p> : null}
          <div className="settings-actions">
            <Button disabled={mutation.isPending} type="submit">Review entitlement change</Button>
          </div>
        </form>

        {confirmation ? (
          <div className="card card--padded" role="group" aria-label="Confirm enterprise entitlement change">
            <h3>Confirm this entitlement change</h3>
            <p>
              Tenant <strong>{confirmation.tenant_id}</strong> will receive an additional branch limit of{' '}
              <strong>{confirmation.custom_additional_branch_limit}</strong>
              {confirmation.custom_member_limit === undefined
                ? ' and the existing custom member limit will be cleared.'
                : ` and a custom member limit of ${confirmation.custom_member_limit}.`}
            </p>
            {confirmation.notes ? <p>Approval notes: {confirmation.notes}</p> : null}
            <div className="settings-actions">
              <Button disabled={mutation.isPending} onClick={confirmEntitlement}>
                {mutation.isPending ? 'Updating entitlement…' : 'Confirm entitlement update'}
              </Button>
              <Button
                disabled={mutation.isPending}
                onClick={() => setConfirmation(null)}
                type="button"
                variant="secondary"
              >
                Cancel
              </Button>
            </div>
          </div>
        ) : null}

        {mutation.isError ? (
          <p className="form-control__error" role="alert">{errorMessage(mutation.error)}</p>
        ) : null}
        {success ? <p className="form-control__success" role="status">{success}</p> : null}
      </section>
    </div>
  )
}
