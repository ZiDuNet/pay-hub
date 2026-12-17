import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { getNotice } from '@/lib/api'
import { useNotificationStore } from '@/stores/notification-store'

import { useNotifications } from '../use-notifications'

const useUnreadTicketsForTest = vi.fn(() => ({ admin: 0, user: 0 }))
const useStatusForTest = vi.fn(() => ({
  status: { announcements: [], announcements_enabled: false },
  loading: false,
}))

vi.mock('@/lib/api', () => ({
  getNotice: vi.fn(),
}))

vi.mock('@/features/tickets/hooks', () => ({
  useUnreadTickets: () => useUnreadTicketsForTest(),
}))

vi.mock('@/hooks/use-status', () => ({
  useStatus: () => useStatusForTest(),
}))

// 自动弹窗只对已登录用户生效，测试默认按登录态跑默认页签逻辑。
vi.mock('@/stores/auth-store', () => ({
  useAuthStore: (selector: (state: { auth: { user: unknown } }) => unknown) =>
    selector({ auth: { user: { id: 1 } } }),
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

function setAnnouncements(items: Record<string, unknown>[]) {
  useStatusForTest.mockReturnValue({
    status: { announcements: items, announcements_enabled: true },
    loading: false,
  } as never)
}

describe('useNotifications default tab', () => {
  beforeEach(() => {
    localStorage.clear()
    useNotificationStore.setState({
      lastReadNotice: '',
      readAnnouncementKeys: [],
    })
    useUnreadTicketsForTest.mockReturnValue({ admin: 0, user: 0 })
    setAnnouncements([])
  })

  afterEach(() => {
    vi.clearAllMocks()
  })

  it('opens on the notice tab when a notice is unread', async () => {
    mockedGetNotice.mockResolvedValue({
      success: true,
      data: '系统维护',
    } as never)

    const { result } = renderHook(() => useNotifications(), { wrapper })
    await waitFor(() => expect(result.current.notice).not.toBe(''))

    act(() => {
      result.current.setPopoverOpen(true)
    })

    expect(result.current.activeTab).toBe('notice')
  })

  it('opens on the announcements tab when only timeline items are unread', async () => {
    mockedGetNotice.mockResolvedValue({ success: true, data: '' } as never)
    setAnnouncements([{ id: 1, type: 'info', content: '新版本' }])

    const { result } = renderHook(() => useNotifications(), { wrapper })
    await waitFor(() => expect(result.current.unreadAnnouncementsCount).toBe(1))

    act(() => {
      result.current.setPopoverOpen(true)
    })

    expect(result.current.activeTab).toBe('announcements')
  })

  it('opens on the ticket tab when both tickets and timeline are unread', async () => {
    mockedGetNotice.mockResolvedValue({ success: true, data: '' } as never)
    setAnnouncements([{ id: 1, type: 'info', content: '新版本' }])
    useUnreadTicketsForTest.mockReturnValue({ admin: 0, user: 2 })

    const { result } = renderHook(() => useNotifications(), { wrapper })
    await waitFor(() => expect(result.current.unreadTicketCount).toBe(2))

    act(() => {
      result.current.setPopoverOpen(true)
    })

    // 优先级：通知 > 工单 > 时间线
    expect(result.current.activeTab).toBe('tickets')
  })

  it('lets the notice outrank the ticket tab when both are unread', async () => {
    mockedGetNotice.mockResolvedValue({
      success: true,
      data: '系统维护',
    } as never)
    useUnreadTicketsForTest.mockReturnValue({ admin: 3, user: 0 })

    const { result } = renderHook(() => useNotifications(), { wrapper })
    await waitFor(() => expect(result.current.unreadTicketCount).toBe(3))

    act(() => {
      result.current.setPopoverOpen(true)
    })

    expect(result.current.activeTab).toBe('notice')
  })

  it('falls back to the notice tab when nothing is unread', async () => {
    mockedGetNotice.mockResolvedValue({ success: true, data: '' } as never)

    const { result } = renderHook(() => useNotifications(), { wrapper })
    await waitFor(() => expect(result.current.loading).toBe(false))

    act(() => {
      result.current.setPopoverOpen(true)
    })

    expect(result.current.activeTab).toBe('notice')
  })
})
