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

describe('useNotifications 默认页签只落在有内容的页签', () => {
  beforeEach(() => {
    localStorage.clear()
    useNotificationStore.setState({
      lastReadNotice: '',
      readAnnouncementKeys: [],
    })
    useUnreadTicketsForTest.mockReturnValue({ admin: 0, user: 0 })
  })

  afterEach(() => {
    vi.clearAllMocks()
  })

  it('通知正文为空、只有时间线公告时，落到时间线而不是空白通知页', async () => {
    mockedGetNotice.mockResolvedValue({ success: true, data: '' } as never)
    setAnnouncements([{ id: 4, type: 'error', content: '停机维护公告' }])

    const { result } = renderHook(() => useNotifications(), { wrapper })
    await waitFor(() => expect(result.current.popoverOpen).toBe(true))

    // 关键回归：不能停在内容为空的通知页。
    expect(result.current.activeTab).toBe('announcements')
    expect(result.current.unreadAnnouncementsCount).toBe(1)
  })

  it('通知与时间线都为空、只有工单未读时，落到工单页', async () => {
    mockedGetNotice.mockResolvedValue({ success: true, data: '' } as never)
    setAnnouncements([])
    useUnreadTicketsForTest.mockReturnValue({ admin: 0, user: 3 })

    const { result } = renderHook(() => useNotifications(), { wrapper })
    await waitFor(() => expect(result.current.popoverOpen).toBe(true))
    expect(result.current.activeTab).toBe('tickets')
  })

  it('全部已读时落到一个有内容的页签，而不是空的通知页', async () => {
    mockedGetNotice.mockResolvedValue({ success: true, data: '' } as never)
    setAnnouncements([{ id: 1, type: 'default', content: '旧公告' }])
    // 把唯一公告标记为已读，模拟“全部已读但时间线仍有内容”。
    useNotificationStore.setState({ readAnnouncementKeys: ['id:1'] })

    const { result } = renderHook(() => useNotifications(), { wrapper })

    act(() => {
      result.current.setPopoverOpen(true)
    })

    expect(result.current.activeTab).toBe('announcements')
  })

  it('自动弹窗打开时不会立刻把当前页签标记为已读', async () => {
    mockedGetNotice.mockResolvedValue({ success: true, data: '' } as never)
    setAnnouncements([{ id: 7, type: 'default', content: '新公告' }])

    const { result } = renderHook(() => useNotifications(), { wrapper })
    await waitFor(() => expect(result.current.popoverOpen).toBe(true))

    // 弹出时用户还没看，红点应保留。
    expect(result.current.unreadAnnouncementsCount).toBe(1)

    // 关闭之后才按停留的页签标记为已读。
    act(() => {
      result.current.setPopoverOpen(false)
    })
    await waitFor(() =>
      expect(useNotificationStore.getState().readAnnouncementKeys).toContain(
        'id:7'
      )
    )
  })

  it('切换到某个页签只把该页签标记为已读', async () => {
    mockedGetNotice.mockResolvedValue({
      success: true,
      data: '系统维护通知',
    } as never)
    setAnnouncements([{ id: 8, type: 'default', content: '新公告' }])

    const { result } = renderHook(() => useNotifications(), { wrapper })
    await waitFor(() => expect(result.current.unreadNoticeCount).toBe(1))

    act(() => {
      result.current.setActiveTab('announcements')
    })

    // 切到时间线只读掉公告；通知正文还没被打开阅读，不应标记已读。
    expect(useNotificationStore.getState().readAnnouncementKeys).toContain(
      'id:8'
    )
    expect(useNotificationStore.getState().lastReadNotice).toBe('')
  })
})
