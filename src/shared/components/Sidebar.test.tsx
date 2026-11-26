import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { Sidebar } from './Sidebar'

describe('Gatherly sidebar', () => {
  it('groups workspace links with headings and keeps the active route accessible', () => {
    render(
      <MemoryRouter initialEntries={['/app/members']}>
        <Sidebar
          brand="Gatherly"
          label="Main navigation"
          logoSrc="/brand/gatherly-logo.png"
          open={false}
          onNavigate={vi.fn()}
          links={[
            { to: '/app', label: 'Dashboard', icon: <span aria-hidden="true">D</span>, end: true, section: 'Workspace' },
            { to: '/app/members', label: 'Members', icon: <span aria-hidden="true">M</span>, section: 'Community' },
            { to: '/app/events', label: 'Events', icon: <span aria-hidden="true">E</span>, section: 'Community' },
          ]}
        />
      </MemoryRouter>,
    )

    expect(screen.getByRole('heading', { name: 'Workspace' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Community' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Members' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: 'Events' })).toHaveAttribute('href', '/app/events')
  })

  it('closes the mobile navigation when a destination is selected', () => {
    const onNavigate = vi.fn()
    render(
      <MemoryRouter initialEntries={['/app']}>
        <Sidebar
          brand="Gatherly"
          label="Main navigation"
          logoSrc="/brand/gatherly-logo.png"
          open
          onNavigate={onNavigate}
          links={[{ to: '/app/members', label: 'Members', icon: <span aria-hidden="true">M</span> }]}
        />
      </MemoryRouter>,
    )

    fireEvent.click(screen.getByRole('link', { name: 'Members' }))
    expect(onNavigate).toHaveBeenCalledOnce()
  })

  it('supports ungrouped navigation for the platform administration sidebar', () => {
    render(
      <MemoryRouter initialEntries={['/platform']}>
        <Sidebar
          brand="Gatherly Platform"
          label="Platform administration navigation"
          logoSrc="/brand/gatherly-logo.png"
          open={false}
          onNavigate={vi.fn()}
          links={[{ to: '/platform', label: 'Platform overview', icon: <span aria-hidden="true">P</span>, end: true }]}
        />
      </MemoryRouter>,
    )

    expect(screen.getByRole('link', { name: 'Platform overview' })).toHaveAttribute('aria-current', 'page')
    expect(screen.queryByRole('heading')).not.toBeInTheDocument()
  })
})
