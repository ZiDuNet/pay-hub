import { api } from '@/lib/api'

export const TICKET_CATEGORIES = [
  'account',
  'api',
  'model',
  'token',
  'invoice',
  'partner',
  'other',
] as const

export const TICKET_STATUSES = ['open', 'answered', 'closed'] as const

export type TicketCategory = (typeof TICKET_CATEGORIES)[number]
export type TicketStatus = (typeof TICKET_STATUSES)[number]

export type Ticket = {
  id: number
  userId: number
  username: string
  title: string
  category: TicketCategory
  status: TicketStatus
  unreadForAdmin: boolean
  unreadForUser: boolean
  createdAt: number
  updatedAt: number
  closedAt: number | null
  closedBy: string | null
  /** 仅管理端列表返回：旁路查询的 new-api 用户信息 */
  userInfo?: {
    quota: number | null
    group: string | null
    status: number | null
  } | null
}

export type TicketMessage = {
  id: number
  ticketId: number
  authorId: number
  authorName: string
  authorRole: 'user' | 'admin'
  body: string
  createdAt: number
}

export type TicketAttachment = {
  id: number
  name: string
  url: string
  mimeType: string
  size: number
}

export type TicketDetail = {
  ticket: Ticket
  messages: TicketMessage[]
  attachments: TicketAttachment[]
}

export type UnreadCounts = {
  admin: number
  user: number
}

type Envelope<T> =
  | { success: true; data: T }
  | { success: false; message: string }

export class TicketsError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'TicketsError'
  }
}

/** 只校验 success，不要求 data —— 用于 PATCH/DELETE 这类无响应体的接口。 */
function assertSuccess(payload: Envelope<unknown>): void {
  if (!payload || payload.success !== true) {
    const message = (payload as { message?: string } | undefined)?.message
    throw new TicketsError(message ?? 'Request failed')
  }
}

function unwrap<T>(payload: Envelope<T>): T {
  if (!payload || payload.success !== true || payload.data === undefined) {
    const message = (payload as { message?: string } | undefined)?.message
    throw new TicketsError(message ?? 'Request failed')
  }
  return payload.data
}

export async function fetchTickets(status?: TicketStatus): Promise<Ticket[]> {
  const response = await api.get<Envelope<Ticket[]>>('/custom-api/tickets', {
    params: status ? { status } : undefined,
    disableDuplicate: true,
  })
  return unwrap(response.data)
}

export async function fetchTicket(id: number): Promise<TicketDetail> {
  const response = await api.get<Envelope<TicketDetail>>(
    `/custom-api/tickets/${id}`,
    { disableDuplicate: true }
  )
  return unwrap(response.data)
}

export async function createTicket(payload: {
  title: string
  category: TicketCategory
  body: string
}): Promise<Ticket> {
  const response = await api.post<Envelope<Ticket>>(
    '/custom-api/tickets',
    payload
  )
  return unwrap(response.data)
}

export async function postTicketMessage(
  id: number,
  body: string
): Promise<void> {
  const response = await api.post<Envelope<unknown>>(
    `/custom-api/tickets/${id}/messages`,
    { body }
  )
  assertSuccess(response.data)
}

export async function updateTicketStatus(
  id: number,
  status: TicketStatus
): Promise<void> {
  const response = await api.patch<Envelope<unknown>>(
    `/custom-api/tickets/${id}`,
    { status }
  )
  assertSuccess(response.data)
}

export async function deleteTicket(id: number): Promise<void> {
  const response = await api.delete<Envelope<unknown>>(
    `/custom-api/tickets/${id}`
  )
  assertSuccess(response.data)
}

export async function uploadTicketAttachment(
  id: number,
  file: File
): Promise<TicketAttachment> {
  const form = new FormData()
  form.append('file', file, file.name)

  const response = await api.post<Envelope<TicketAttachment>>(
    `/custom-api/tickets/${id}/attachments`,
    form,
    { headers: { 'Content-Type': 'multipart/form-data' } }
  )
  return unwrap(response.data)
}

export async function fetchUnreadCounts(): Promise<UnreadCounts> {
  const response = await api.get<Envelope<UnreadCounts>>(
    '/custom-api/tickets/unread',
    { disableDuplicate: true }
  )
  return unwrap(response.data)
}

export async function fetchAdminTickets(filters?: {
  status?: TicketStatus
  category?: TicketCategory
}): Promise<Ticket[]> {
  const response = await api.get<Envelope<Ticket[]>>(
    '/custom-api/admin/tickets',
    { params: filters, disableDuplicate: true }
  )
  return unwrap(response.data)
}
