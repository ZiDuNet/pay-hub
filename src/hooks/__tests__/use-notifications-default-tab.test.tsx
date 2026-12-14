import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { getNotice } from '@/lib/api'
import { useNotificationStore } from '@/stores/notification-store'

import { useNotifications } from '../use-notifications'

vi.mock('@/lib/api', () => ({
  getNotice: vi.fn(),
}))

const useUnreadTicketsForTest = vi.fn(() => ({ admin: 0, user: 0 }))

vi.mock('@/features/tickets/hooks', () => ({
  useUnreadTickets: () => useUnreadTicketsForTest(),
}))

vi.mock('@/hooks/use-status', () => ({
  useStatus: () => ({
    status: { announcements: [], announcements_enabled: false },
    loading: false,
  }),
}))

const mockedGetNotice = vi.mocked(getNotice)

function wrapper(props: { children: ReactNode }) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return (
    <QueryClientProvider client={queryClient}>
      {props.children}
    </QueryClientProvider>
  )
}

function resetNotificationStore() {
  useNotificationStore.setState({
    lastReadNotice: '',
    readAnnouncementKeys: [],
  })
}

describe('useNotifications default tab on open', () => {
  beforeEach(() => {
    resetNotificationStore()
    localStorage.clear()
  })

  afterEach(() => {
    vi.clearAllMocks()
  })

  it('opens on the notice tab when a notice exists', async () => {
    mockedGetNotice.mockResolvedValue({
      success: true,
      data: '系统将在今晚维护',
    } as never)

    const { result } = renderHook(() => useNotifications(), {
      wrapper,
    })

    await waitFor(() => expect(result.current.notice).not.toBe(''))

    act(() => {
      result.current.setPopoverOpen(true)
    })

    expect(result.current.activeTab).toBe('notice')
  })

  it('opens on the timeline tab when there is no notice', async () => {
    mockedGetNotice.mockResolvedValue({ success: true, data: '' } as never)

    const { result } = renderHook(() => useNotifications(), {
      wrapper,
    })

    await waitFor(() => expect(result.current.loading).toBe(false))

    act(() => {
      result.current.setPopoverOpen(true)
    })

    expect(result.current.activeTab).toBe('announcements')
  })
})

describe('ticket unread in the notification center', () => {
  const ticketMock = vi.mocked(useUnreadTicketsForTest)

  beforeEach(() => {
    resetNotificationStore()
    localStorage.clear()
    ticketMock.mockReturnValue({ admin: 9, user: 0 })
  })

  afterEach(() => {
    vi.clearAllMocks()
  })

  it('counts admin-side unread tickets as well', async () => {
    mockedGetNotice.mockResolvedValue({ success: true, data: '' } as never)

    const { result } = renderHook(() => useNotifications(), { wrapper })

    await waitFor(() => expect(result.current.unreadTicketCount).toBe(9))

    // 管理员有待处理工单时同样进通知中心，并默认落到工单页签
    expect(result.current.unreadCount).toBe(9)

    act(() => {
      result.current.setPopoverOpen(true)
    })

    expect(result.current.activeTab).toBe('tickets')
  })

  it('opens the ticket tab when the user has unread ticket replies', async () => {
    ticketMock.mockReturnValue({ admin: 0, user: 2 })
    mockedGetNotice.mockResolvedValue({ success: true, data: '' } as never)

    const { result } = renderHook(() => useNotifications(), { wrapper })

    await waitFor(() => expect(result.current.unreadTicketCount).toBe(2))

    act(() => {
      result.current.setPopoverOpen(true)
    })

    expect(result.current.activeTab).toBe('tickets')
  })
})
