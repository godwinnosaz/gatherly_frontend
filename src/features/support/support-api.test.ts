import type { AxiosResponse } from 'axios'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { apiClient, scopedRequestHeaders } from '../../shared/api/api-client'
import { createSupportTicket, getMySupportTicket, getMySupportTickets, replyToSupportTicket } from './support-api'

afterEach(() => vi.restoreAllMocks())

describe('tenant support API', () => {
  it('lists only the authenticated tenant support tickets', async () => {
    const request = vi.spyOn(apiClient, 'get').mockResolvedValue({
      data: { status: true, data: [{ ticket_id: 'tkt-1', subject: 'Billing question', status: 'open' }] },
    } as AxiosResponse)
    await expect(getMySupportTickets()).resolves.toMatchObject([{ ticket_id: 'tkt-1', subject: 'Billing question' }])
    expect(request).toHaveBeenCalledWith('/support/my-tickets', { headers: scopedRequestHeaders('tenant') })
  })

  it('creates a support request with the tenant token', async () => {
    const request = vi.spyOn(apiClient, 'post').mockResolvedValue({
      data: { status: true, data: { ticket_id: 'tkt-2', status: 'open' } },
    } as AxiosResponse)
    const payload = { subject: 'Cannot open reports', category: 'technical', message: 'The report page does not load for our administrators.' }
    await expect(createSupportTicket(payload)).resolves.toEqual({ ticket_id: 'tkt-2', status: 'open' })
    expect(request).toHaveBeenCalledWith('/support/create', payload, { headers: scopedRequestHeaders('tenant') })
  })

  it('loads a tenant-visible conversation and sends public replies', async () => {
    const get = vi.spyOn(apiClient, 'get').mockResolvedValue({
      data: { status: true, data: { ticket_id: 'tkt-1', subject: 'Billing question', status: 'open', messages: [] } },
    } as AxiosResponse)
    await expect(getMySupportTicket('tkt-1')).resolves.toMatchObject({ ticket_id: 'tkt-1', messages: [] })
    expect(get).toHaveBeenCalledWith('/support/ticket/tkt-1', { headers: scopedRequestHeaders('tenant') })

    const post = vi.spyOn(apiClient, 'post').mockResolvedValue({
      data: { status: true, data: { ticket_id: 'tkt-1', status: 'open' } },
    } as AxiosResponse)
    await expect(replyToSupportTicket('tkt-1', 'Here is the requested detail.')).resolves.toBeUndefined()
    expect(post).toHaveBeenCalledWith('/support/reply/tkt-1', { message: 'Here is the requested detail.' }, {
      headers: scopedRequestHeaders('tenant'),
    })
  })
})
