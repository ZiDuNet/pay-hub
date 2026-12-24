/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
GNU Affero General Public License for more details.

You should have received a copy of the GNU Affero General Public License
along with this program. If not, see <https://www.gnu.org/licenses/>.

For commercial licensing, please contact support@quantumnous.com
*/
import { useQuery } from '@tanstack/react-query'
import { useEffect, useMemo, useState } from 'react'

import { useUnreadTickets } from '@/features/tickets/hooks'
import { useStatus } from '@/hooks/use-status'
import { getNotice } from '@/lib/api'
import { requireServerSuccess } from '@/lib/server-error-message'
import { useAuthStore } from '@/stores/auth-store'
import { useNotificationStore } from '@/stores/notification-store'

const AUTO_POPUP_SIGNATURE_KEY = 'new-api:notification-auto-popup-signature'

function readAutoPopupSignature(): string {
  try {
    return window.localStorage.getItem(AUTO_POPUP_SIGNATURE_KEY) ?? ''
  } catch {
    return ''
  }
}

function writeAutoPopupSignature(signature: string): void {
  try {
    window.localStorage.setItem(AUTO_POPUP_SIGNATURE_KEY, signature)
  } catch {
    // 隐私模式或存储被禁用：忽略，退化成每次都会弹
  }
}

function hashString(input: string): string {
  let hash = 0
  if (!input) return '0'

  for (let i = 0; i < input.length; i += 1) {
    const chr = input.charCodeAt(i)
    hash = (hash << 5) - hash + chr
    hash |= 0
  }

  return hash.toString(36)
}

/**
 * Generate a unique key for an announcement
 * Prefer backend id, fall back to a content hash so edits register
 */
export function getAnnouncementKey(item: Record<string, unknown>): string {
  if (!item) return ''

  if (item.id !== undefined && item.id !== null) {
    return `id:${item.id}`
  }

  const fingerprint = JSON.stringify({
    publishDate: (item?.publishDate as string) || '',
    content: ((item?.content as string) || '').trim(),
    extra: ((item?.extra as string) || '').trim(),
    type: (item?.type as string) || '',
    title: ((item?.title as string) || '').trim(),
    link: ((item?.link as string) || '').trim(),
  })
  return `hash:${hashString(fingerprint)}`
}

/**
 * Hook to manage notifications (Notice + Announcements)
 * Provides unread counts and read status management
 */
export function useNotifications(options: { autoPopup?: boolean } = {}) {
  // 公开页面（首页 / 价格页等）传 autoPopup:false，只保留铃铛红点与手动打开，
  // 不自动弹窗打扰；后台控制台等内部页面仍保持自动弹窗。
  const autoPopup = options.autoPopup ?? true
  const signedIn = useAuthStore((state) => Boolean(state.auth.user))
  const [popoverOpen, setPopoverOpen] = useState(false)
  const [activeTab, setActiveTab] = useState<
    'notice' | 'announcements' | 'tickets'
  >('notice')

  // Fetch Notice from API
  const {
    data: noticeResponse,
    isLoading: noticeLoading,
    refetch: refetchNotice,
  } = useQuery({
    queryKey: ['notice'],
    queryFn: async () => requireServerSuccess(await getNotice()),
    staleTime: 1000 * 60 * 5, // 5 minutes
  })

  // Fetch Announcements from status
  const { status, loading: statusLoading } = useStatus()
  const announcementsEnabled = status?.announcements_enabled ?? false
  const announcements = useMemo<Record<string, unknown>[]>(() => {
    if (!announcementsEnabled) return []
    return ((status?.announcements || []) as Record<string, unknown>[]).slice(
      0,
      20
    )
  }, [announcementsEnabled, status?.announcements])

  // Notification store
  const {
    lastReadNotice,
    markNoticeRead,
    markAnnouncementsRead,
    isAnnouncementRead,
  } = useNotificationStore()

  // Extract notice content
  const noticeContent = noticeResponse?.success
    ? (noticeResponse.data || '').trim()
    : ''

  // 工单未读：用户侧=我的工单有新回复；管理员侧=有待处理的新工单。
  // 接口已按角色返回，普通用户的 admin 恒为 0。
  const unreadTickets = useUnreadTickets()
  const ticketUnread = unreadTickets.user + unreadTickets.admin

  // Calculate unread counts
  const unreadCounts = useMemo(() => {
    const noticeUnread =
      noticeContent && noticeContent !== lastReadNotice ? 1 : 0

    const announcementsUnread = announcements.filter(
      (item: Record<string, unknown>) => {
        const key = getAnnouncementKey(item)
        return !isAnnouncementRead(key)
      }
    ).length

    return {
      notice: noticeUnread,
      announcements: announcementsUnread,
      tickets: ticketUnread,
      total: noticeUnread + announcementsUnread + ticketUnread,
    }
  }, [
    noticeContent,
    lastReadNotice,
    announcements,
    isAnnouncementRead,
    ticketUnread,
  ])

  // 通知内容 / 公告 / 工单未读的"快照"，变了才考虑弹一次
  const signature = useMemo(() => {
    const noticePart = noticeContent ? hashString(noticeContent) : ''
    const announcementPart = announcements
      .map((item: Record<string, unknown>) => getAnnouncementKey(item))
      .sort()
      .join(',')
    return `${noticePart}|${announcementPart}|${ticketUnread}`
  }, [noticeContent, announcements, ticketUnread])

  const [autoPopupSignature, setAutoPopupSignature] = useState(
    readAutoPopupSignature
  )

  const loading = noticeLoading || statusLoading

  const markAnnouncementsAsRead = () => {
    if (announcements.length > 0) {
      const allKeys = announcements.map((item: Record<string, unknown>) =>
        getAnnouncementKey(item)
      )
      markAnnouncementsRead(allKeys)
    }
  }

  // 默认页签只在「确实有可展示内容」的页签里挑选，避免自动弹窗停在空白页签上
  // （常见场景：/api/notice 为空、只有时间线公告，却落在空的通知页）。
  // 内容判定：通知看正文是否为空、工单看是否有未读、时间线看列表长度。
  // 在有内容的页签中，仍按原来的未读优先级 通知 > 工单 > 时间线 取第一个。
  const resolveDefaultTab = (): 'notice' | 'announcements' | 'tickets' => {
    const candidates: {
      tab: 'notice' | 'tickets' | 'announcements'
      unread: number
    }[] = []

    if (noticeContent !== '') {
      candidates.push({ tab: 'notice', unread: unreadCounts.notice })
    }
    if (unreadCounts.tickets > 0) {
      candidates.push({ tab: 'tickets', unread: unreadCounts.tickets })
    }
    if (announcements.length > 0) {
      candidates.push({
        tab: 'announcements',
        unread: unreadCounts.announcements,
      })
    }

    const firstUnread = candidates.find((item) => item.unread > 0)
    if (firstUnread) return firstUnread.tab
    if (candidates.length > 0) return candidates[0].tab
    // 全都没有内容：停留在通知页，由空态给出提示。
    return 'notice'
  }

  // 只把「用户真正看到的那个页签」标记为已读。
  // 之前无论落到哪个页签都会顺手把通知标为已读，导致点开看工单时通知红点凭空消失。
  const markTabRead = (tab: 'notice' | 'announcements' | 'tickets') => {
    if (tab === 'notice' && noticeContent) {
      markNoticeRead(noticeContent)
    }
    if (tab === 'announcements') {
      markAnnouncementsAsRead()
    }
  }

  // Handle popover open
  // 打开时不立即标记已读：自动弹窗刚出现时用户还没看，先消掉红点会让
  // 后续很难再提醒；改成关闭时再按停留的页签标记。
  const handleOpenPopover = (tab?: 'notice' | 'announcements' | 'tickets') => {
    const nextTab = tab ?? resolveDefaultTab()
    setActiveTab(nextTab)
    setPopoverOpen(true)
  }

  const handlePopoverOpenChange = (open: boolean) => {
    if (open) {
      // 每次打开都按当前是否有未读内容决定默认页签，而不是沿用上次停留的页签。
      handleOpenPopover()
      return
    }

    // 关闭时把用户停留的页签标记为已读。
    markTabRead(activeTab)
    setPopoverOpen(false)
  }

  // 自动弹窗：内容签名变了且有未读时，按默认页签打开一次。
  // 仅对已登录用户生效：公开首页/价格页等匿名浏览不打搅访客，
  // 铃铛红点仍然保留，用户点开才看。匿名期间不写入签名，
  // 这样登录后第一次进入仍会正常弹一次。
  useEffect(() => {
    // 自动弹窗：仅登录用户在允许自动弹窗的页面（控制台等）触发。
    // 公开页面传 autoPopup:false 时完全不弹；匿名浏览也绝不自动弹。
    // 铃铛红点始终保留，用户主动点开才看；匿名 / 关闭自动弹期间不写签名，
    // 便于之后在允许的页面首次进入时正常弹一次。
    if (!autoPopup) return
    if (!signedIn) return
    if (loading) return
    if (signature === autoPopupSignature) return

    setAutoPopupSignature(signature)
    writeAutoPopupSignature(signature)

    // 只在有未读时弹；读完后的计数归零不算新内容
    if (unreadCounts.total > 0) {
      handleOpenPopover()
    }
    // handleOpenPopover 每次渲染都会重建，用 ref 语义会引入额外复杂度
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    autoPopup,
    signedIn,
    loading,
    signature,
    autoPopupSignature,
    unreadCounts.total,
  ])

  // Handle tab change - 切到哪个页签就把哪个页签标记为已读
  const handleTabChange = (tab: 'notice' | 'announcements' | 'tickets') => {
    setActiveTab(tab)
    markTabRead(tab)
  }

  return {
    // Data
    notice: noticeContent,
    announcements,
    loading: noticeLoading || statusLoading,

    // Unread counts
    unreadCount: unreadCounts.total,
    unreadNoticeCount: unreadCounts.notice,
    unreadAnnouncementsCount: unreadCounts.announcements,
    unreadTicketCount: unreadCounts.tickets,

    // Popover state
    popoverOpen,
    setPopoverOpen: handlePopoverOpenChange,
    activeTab,
    setActiveTab: handleTabChange,

    // Actions
    openPopover: handleOpenPopover,
    closePopover: () => setPopoverOpen(false),
    refetchNotice,
  }
}
