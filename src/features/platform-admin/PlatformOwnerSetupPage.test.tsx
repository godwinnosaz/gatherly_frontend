import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { PlatformOwnerSetupPage } from './PlatformOwnerSetupPage'

function renderSetupPage() {
  return render(
    <MemoryRouter>
      <PlatformOwnerSetupPage />
    </MemoryRouter>,
  )
}

function mockSetupResponse(
  body: Record<string, unknown>,
  ok = true,
  status = 200,
) {
  const fetchMock = vi.fn().mockResolvedValue({
    ok,
    status,
    json: async () => body,
  } as Response)
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('Platform Owner initial setup', () => {
  it('submits the one-time key and confirmed password to the setup endpoint', async () => {
    const request = mockSetupResponse({
      status: true,
      message: 'The first Platform Owner account was created successfully.',
      account: {
        email: 'osarogodwin17@gmail.com',
        role: 'platform_owner',
      },
      setup_locked: true,
    })

    renderSetupPage()
    fireEvent.change(screen.getByLabelText('One-time setup key'), {
      target: { value: 'one-time-setup-secret' },
    })
    fireEvent.change(screen.getByLabelText('Create password'), {
      target: { value: 'a-very-strong-password-2026' },
    })
    fireEvent.change(screen.getByLabelText('Confirm password'), {
      target: { value: 'a-very-strong-password-2026' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Create Platform Owner' }))

    expect(await screen.findByRole('heading', { name: 'Platform Owner created' })).toBeInTheDocument()
    expect(screen.getByText('osarogodwin17@gmail.com')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Continue to Platform sign in' })).toHaveAttribute(
      'href',
      '/platform/login',
    )
    expect(request).toHaveBeenCalledOnce()
    expect(request).toHaveBeenCalledWith(
      'https://apiv.gatherly.com.ng/api/platform/initialSetup',
      expect.objectContaining({
        method: 'POST',
        credentials: 'include',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          setup_key: 'one-time-setup-secret',
          password: 'a-very-strong-password-2026',
          password_confirm: 'a-very-strong-password-2026',
        }),
      }),
    )
    expect(screen.queryByDisplayValue('one-time-setup-secret')).not.toBeInTheDocument()
  })

  it('does not submit when password confirmation does not match', () => {
    const request = mockSetupResponse({ status: true })
    renderSetupPage()

    fireEvent.change(screen.getByLabelText('One-time setup key'), {
      target: { value: 'one-time-setup-secret' },
    })
    fireEvent.change(screen.getByLabelText('Create password'), {
      target: { value: 'a-very-strong-password-2026' },
    })
    fireEvent.change(screen.getByLabelText('Confirm password'), {
      target: { value: 'a-different-password-2026' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Create Platform Owner' }))

    expect(screen.getByRole('alert')).toHaveTextContent('The password confirmation does not match.')
    expect(request).not.toHaveBeenCalled()
  })

  it('shows server errors without claiming that an account was created', async () => {
    const request = mockSetupResponse(
      { status: false, message: 'A Platform Owner bootstrap has already been completed or recorded.' },
      false,
      409,
    )
    renderSetupPage()

    fireEvent.change(screen.getByLabelText('One-time setup key'), {
      target: { value: 'one-time-setup-secret' },
    })
    fireEvent.change(screen.getByLabelText('Create password'), {
      target: { value: 'a-very-strong-password-2026' },
    })
    fireEvent.change(screen.getByLabelText('Confirm password'), {
      target: { value: 'a-very-strong-password-2026' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Create Platform Owner' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'A Platform Owner bootstrap has already been completed or recorded.',
    )
    expect(screen.queryByRole('heading', { name: 'Platform Owner created' })).not.toBeInTheDocument()
    expect(request).toHaveBeenCalledOnce()
  })
})
