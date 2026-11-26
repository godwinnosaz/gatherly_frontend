import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from './Table'

describe('Table', () => {
  it('exposes horizontally scrollable table content as a keyboard-focusable region', () => {
    render(
      <Table>
        <TableHead>
          <TableRow><TableHeader>Name</TableHeader></TableRow>
        </TableHead>
        <TableBody>
          <TableRow><TableCell>Ada Lovelace</TableCell></TableRow>
        </TableBody>
      </Table>,
    )

    const region = screen.getByRole('region', { name: 'Scrollable table' })
    expect(region).toHaveAttribute('tabindex', '0')
    expect(region).toContainElement(screen.getByRole('table'))
    expect(screen.getByRole('columnheader', { name: 'Name' })).toBeInTheDocument()
    expect(screen.getByRole('cell', { name: 'Ada Lovelace' })).toBeInTheDocument()
  })
})
