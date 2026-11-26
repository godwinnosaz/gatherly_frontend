import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { EmptyState, ErrorState, LoadingIndicator } from './Feedback'

describe('shared feedback states', () => {
  it('uses the Gatherly logo in accessible loading feedback', () => {
    render(<LoadingIndicator label="Loading members" />)
    expect(screen.getByRole('status', { name: 'Loading members' })).toBeInTheDocument()
    expect(document.querySelector('.brand-loader__logo')).toHaveAttribute(
      'src',
      '/brand/gatherly-logo.png',
    )
  })

  it('announces empty results without presenting them as an error', () => {
    render(<EmptyState title="No members found" description="Try another search." />)
    expect(screen.getByText('No members found').closest('section')).toHaveAttribute('aria-live', 'polite')
    expect(screen.getByRole('heading', { name: 'No members found' })).toBeInTheDocument()
  })

  it('announces request failures as alerts', () => {
    render(<ErrorState title="Unable to load members" message="Please retry." />)
    expect(screen.getByRole('alert')).toHaveTextContent('Please retry.')
  })
})
