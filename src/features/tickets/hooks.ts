import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { useAuthStore } from '@/stores/auth-store'

import {
  createTicket,
  deleteTicket,
  fetchAdminTickets,
  fetchTicket,
  fetchTickets,
  fetchUnreadCounts,
  postTicketMessage,
  updateTicketStatus,
  uploadTicketAttachment,
  type Ticket,
  type TicketCategory,
  type TicketStatus,
} from './api'

export const TICKETS_KEY = 'tickets'
export const TICKETS_UNREAD_KEY = 'tickets-unread'

/**
 * 未读数变化频繁但量小：轮询 30 秒，切回标签页立即刷。
 *
 * 只在已登录时请求：未读数接口要求鉴权，匿名访问公开页（首页、定价页）时
 * 请求会拿到 401，进而触发全局的刷新/跳登录逻辑，把访客从首页踢到登录页。
 */
export function useUnreadTickets() {
  const signedIn = useAuthStore((state) => Boolean(state.auth.user))
  const query = useQuery({
    queryKey: [TICKETS_UNREAD_KEY],
    queryFn: fetchUnreadCounts,
    enabled: signedIn,
    // 失败时按钮不显示数字即可，不必打扰用户
    meta: { errorToast: false },
    refetchInterval: 30_000,
    refetchOnWindowFocus: true,
    staleTime: 15_000,
  })

  return query.data ?? { admin: 0, user: 0 }
}

export function useTickets(status?: TicketStatus, enabled = true) {
  return useQuery({
    queryKey: [TICKETS_KEY, 'mine', status ?? 'all'],
    queryFn: () => fetchTickets(status),
    enabled,
    // 通知中心里打开工单页签是顺带加载，接口失败静默处理即可，
    // 不该在页面顶部连弹多条 504 之类的错误 toast。
    meta: { errorToast: false },
  })
}

export function useAdminTickets(
  filters?: {
    status?: TicketStatus
    category?: TicketCategory
  },
  enabled = true
) {
  return useQuery({
    queryKey: [TICKETS_KEY, 'admin', filters ?? {}],
    queryFn: () => fetchAdminTickets(filters),
    enabled,
    meta: { errorToast: false },
  })
}

export function useTicket(id: number, enabled = true) {
  return useQuery({
    queryKey: [TICKETS_KEY, 'detail', id],
    queryFn: () => fetchTicket(id),
    // 删除后组件还在卸载的路上，停掉查询避免撞 404
    enabled: enabled && Number.isFinite(id) && id > 0,
  })
}

export function useCreateTicket() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: createTicket,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: [TICKETS_KEY] })
      void queryClient.invalidateQueries({ queryKey: [TICKETS_UNREAD_KEY] })
    },
  })
}

export function usePostTicketMessage(id: number) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (body: string) => postTicketMessage(id, body),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: [TICKETS_KEY] })
      void queryClient.invalidateQueries({ queryKey: [TICKETS_UNREAD_KEY] })
    },
  })
}

export function useUpdateTicketStatus(id: number) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (status: TicketStatus) => updateTicketStatus(id, status),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: [TICKETS_KEY] })
      void queryClient.invalidateQueries({ queryKey: [TICKETS_UNREAD_KEY] })
    },
  })
}

export function useUploadAttachment(id: number) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (file: File) => uploadTicketAttachment(id, file),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: [TICKETS_KEY, 'detail', id],
      })
    },
  })
}

export function useDeleteTicket() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (id: number) => deleteTicket(id),
    onSuccess: (_data, id) => {
      // 先移除详情查询：工单已经没了，留着它必然触发一次 404 的 refetch，
      // 那个 404 会被全局错误处理弹成 "Not found"，紧挨着成功提示。
      queryClient.removeQueries({ queryKey: [TICKETS_KEY, 'detail', id] })

      void queryClient.invalidateQueries({ queryKey: [TICKETS_KEY, 'mine'] })
      void queryClient.invalidateQueries({ queryKey: [TICKETS_KEY, 'admin'] })
      void queryClient.invalidateQueries({ queryKey: [TICKETS_UNREAD_KEY] })
    },
  })
}

/** 状态徽章的文案与配色，列表和详情共用。 */
export const TICKET_STATUS_META: Record<
  TicketStatus,
  { labelKey: string; className: string }
> = {
  open: {
    labelKey: 'Awaiting reply',
    className: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
  },
  answered: {
    labelKey: 'Replied',
    className: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
  },
  closed: {
    labelKey: 'Closed',
    className: 'bg-muted text-muted-foreground',
  },
}

export const TICKET_CATEGORY_LABEL: Record<TicketCategory, string> = {
  account: 'Account & Billing',
  api: 'API errors',
  model: 'Models & Pricing',
  token: 'Tokens & Groups',
  invoice: 'Invoices',
  partner: 'Partnership',
  other: 'Other',
}

export function sortByUpdated(tickets: Ticket[]): Ticket[] {
  return [...tickets].sort((a, b) => b.updatedAt - a.updatedAt)
}
