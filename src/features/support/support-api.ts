import { apiClient, scopedRequestHeaders } from '../../shared/api/api-client'
import { unwrapApiResponse } from '../../shared/api/api-response'

export type SupportTicketStatus = 'open' | 'in_progress' | 'waiting_customer' | 'resolved' | 'closed'

export interface SupportTicketSummary {
  ticket_id: string
  subject: string
  category: string
  priority: string
  status: SupportTicketStatus
  last_message_at: string | null
  created_at: string
  updated_at: string
}

export interface SupportTicketMessage {
  message_id: string
  author_type: 'tenant' | 'platform'
  body: string
  created_at: string
}

export interface SupportTicket extends SupportTicketSummary {
  messages: SupportTicketMessage[]
}

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function list(value: unknown): SupportTicketSummary[] {
  if (!Array.isArray(value)) throw new Error('The API returned an invalid support ticket list.')
  return value as SupportTicketSummary[]
}

export async function getMySupportTickets(): Promise<SupportTicketSummary[]> {
  const response = await apiClient.get('/support/my-tickets', { headers: scopedRequestHeaders('tenant') })
  return list(unwrapApiResponse(response))
}

export async function getMySupportTicket(ticketId: string): Promise<SupportTicket> {
  const response = await apiClient.get(`/support/ticket/${encodeURIComponent(ticketId)}`, { headers: scopedRequestHeaders('tenant') })
  const value = unwrapApiResponse(response)
  if (!record(value) || !Array.isArray(value.messages)) throw new Error('The API returned an invalid support ticket.')
  return value as unknown as SupportTicket
}

export async function createSupportTicket(payload: { subject: string; category: string; message: string }): Promise<{ ticket_id: string; status: string }> {
  const response = await apiClient.post('/support/create', payload, { headers: scopedRequestHeaders('tenant') })
  const value = unwrapApiResponse(response)
  if (!record(value) || typeof value.ticket_id !== 'string' || typeof value.status !== 'string') {
    throw new Error('The API returned an invalid support ticket creation response.')
  }
  return { ticket_id: value.ticket_id, status: value.status }
}

export async function replyToSupportTicket(ticketId: string, message: string): Promise<void> {
  const response = await apiClient.post(`/support/reply/${encodeURIComponent(ticketId)}`, { message }, {
    headers: scopedRequestHeaders('tenant'),
  })
  const value = unwrapApiResponse(response)
  if (!record(value) || value.ticket_id !== ticketId) throw new Error('The API returned an invalid support reply response.')
}
