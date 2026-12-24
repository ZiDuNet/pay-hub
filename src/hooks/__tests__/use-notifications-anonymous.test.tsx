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

let signedInForTest = true

vi.mock('@/lib/api', () => ({
  getNotice: vi.fn(),
}))

vi.mock('@/features/tickets/hooks', () => ({
  useUnreadTickets: () => useUnreadTicketsForTest(),
}))

vi.mock('@/hooks/use-status', () => ({
  useStatus: () => useStatusForTest(),
}))

vi.mock('@/stores/auth-store', () => ({
  useAuthStore: (selector: (state: { auth: { user: unknown } }) => unknown) =>
    selector({ auth: { user: signedInForTest ? { id: 1 } : null } }),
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

describe('useNotifications 匿名不自动弹窗', () => {
  beforeEach(() => {
    localStorage.clear()
    useNotificationStore.setState({
      lastReadNotice: '',
      readAnnouncementKeys: [],
    })
    useUnreadTicketsForTest.mockReturnValue({ admin: 0, user: 0 })
    useStatusForTest.mockReturnValue({
      status: { announcements: [], announcements_enabled: false },
      loading: false,
    } as never)
  })

  afterEach(() => {
    vi.clearAllMocks()
    signedInForTest = true
  })

  it('未登录时即使有未读公告也不自动弹窗', async () => {
    signedInForTest = false
    mockedGetNotice.mockResolvedValue({ success: true, data: '' } as never)
    setAnnouncements([{ id: 1, type: 'error', content: '停服维护' }])

    const { result } = renderHook(() => useNotifications(), { wrapper })

    // 未读计数照常计算，铃铛红点不受影响。
    await waitFor(() => expect(result.current.unreadCount).toBe(1))
    // 但不允许自动打开弹窗。
    expect(result.current.popoverOpen).toBe(false)
  })

  it('未登录时不会写入自动弹窗签名，登录后仍会弹一次', async () => {
    signedInForTest = false
    mockedGetNotice.mockResolvedValue({ success: true, data: '' } as never)
    setAnnouncements([{ id: 1, type: 'error', content: '停服维护' }])

    const first = renderHook(() => useNotifications(), { wrapper })
    await waitFor(() => expect(first.result.current.unreadCount).toBe(1))

    // 匿名期间不应把签名落盘，否则登录后会被当成“已弹过”。
    expect(
      localStorage.getItem('new-api:notification-auto-popup-signature')
    ).toBeNull()
    expect(first.result.current.popoverOpen).toBe(false)
    first.unmount()

    // 同一批内容、改为已登录后重新挂载，应自动弹出。
    signedInForTest = true
    const second = renderHook(() => useNotifications(), { wrapper })
    await waitFor(() => expect(second.result.current.popoverOpen).toBe(true))
  })

  it('已登录时保持原有自动弹窗行为', async () => {
    signedInForTest = true
    mockedGetNotice.mockResolvedValue({ success: true, data: '' } as never)
    setAnnouncements([{ id: 2, type: 'default', content: '新版本上线' }])

    const { result } = renderHook(() => useNotifications(), { wrapper })

    await waitFor(() => expect(result.current.popoverOpen).toBe(true))
    expect(
      localStorage.getItem('new-api:notification-auto-popup-signature')
    ).not.toBeNull()
  })

  it('公开页传 autoPopup:false 时，登录用户也不自动弹窗', async () => {
    signedInForTest = true
    mockedGetNotice.mockResolvedValue({ success: true, data: '' } as never)
    setAnnouncements([{ id: 1, type: 'warning', content: '维护通知' }])

    const { result } = renderHook(
      () => useNotifications({ autoPopup: false }),
      { wrapper }
    )

    // 有未读，但 public 页不允许自动弹。
    await waitFor(() => expect(result.current.unreadAnnouncementsCount).toBe(1))
    expect(result.current.popoverOpen).toBe(false)

    // 用户仍可手动打开。
    act(() => result.current.openPopover())
    expect(result.current.popoverOpen).toBe(true)
  })

  it('匿名用户仍可手动打开通知中心', async () => {
    signedInForTest = false
    mockedGetNotice.mockResolvedValue({ success: true, data: '' } as never)
    setAnnouncements([{ id: 3, type: 'default', content: '公告内容' }])

    const { result } = renderHook(() => useNotifications(), { wrapper })
    await waitFor(() => expect(result.current.unreadCount).toBe(1))

    act(() => {
      result.current.setPopoverOpen(true)
    })

    expect(result.current.popoverOpen).toBe(true)
  })
})
