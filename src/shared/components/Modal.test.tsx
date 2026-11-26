import { fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { Modal } from './Modal'

describe('Modal accessibility', () => {
  it('uses a unique accessible title for each dialog instance', () => {
    render(
      <>
        <Modal onClose={vi.fn()} open title="First dialog" />
        <Modal onClose={vi.fn()} open title="Second dialog" />
      </>,
    )
    const firstDialog = screen.getByRole('dialog', { name: 'First dialog' })
    const secondDialog = screen.getByRole('dialog', { name: 'Second dialog' })
    expect(screen.getAllByRole('dialog')).toHaveLength(2)
    expect(firstDialog.getAttribute('aria-labelledby')).not.toBe(secondDialog.getAttribute('aria-labelledby'))
  })

  it('includes textareas in the focus loop', () => {
    render(<Modal onClose={vi.fn()} open title="Message dialog"><textarea aria-label="Message" /></Modal>)
    screen.getByRole('textbox', { name: 'Message' }).focus()
    fireEvent.keyDown(document, { key: 'Tab' })
    expect(screen.getByRole('button', { name: 'Close dialog' })).toHaveFocus()
  })

  it('returns focus to the opener when closed and closes on Escape', () => {
    const onClose = vi.fn()
    function Harness() {
      const [open, setOpen] = useState(false)
      return (
        <>
          <button onClick={() => setOpen(true)} type="button">Open dialog</button>
          <Modal onClose={() => { onClose(); setOpen(false) }} open={open} title="Confirm action">
            <textarea aria-label="Details" />
          </Modal>
        </>
      )
    }
    render(<Harness />)
    const opener = screen.getByRole('button', { name: 'Open dialog' })
    opener.focus()
    fireEvent.click(opener)
    expect(screen.getByRole('dialog', { name: 'Confirm action' })).toBeInTheDocument()
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(onClose).toHaveBeenCalledOnce()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(opener).toHaveFocus()
  })

  it('moves focus back inside when Tab is pressed from outside the dialog', () => {
    render(
      <>
        <button type="button">Outside</button>
        <Modal onClose={vi.fn()} open title="Focus trap"><input aria-label="Inside" /></Modal>
      </>,
    )
    screen.getByRole('button', { name: 'Outside' }).focus()
    fireEvent.keyDown(document, { key: 'Tab' })
    expect(screen.getByRole('button', { name: 'Close dialog' })).toHaveFocus()
  })
})
