import { render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { BillingPageBoundary } from './BillingPageBoundary'

function BrokenBillingContent(): never {
  throw new Error('Malformed billing payload')
}

afterEach(() => vi.restoreAllMocks())

describe('BillingPageBoundary', () => {
  it('keeps an unexpected billing render error inside the billing route', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    render(<BillingPageBoundary><BrokenBillingContent /></BillingPageBoundary>)
    expect(screen.getByRole('heading', { name: 'Billing is temporarily unavailable' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Reload billing' })).toBeInTheDocument()
    expect(screen.getByText(/Your subscription and payment records have not been changed/)).toBeInTheDocument()
  })
})
