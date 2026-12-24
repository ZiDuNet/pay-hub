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
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import i18next from 'i18next'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { useAuthStore } from '@/stores/auth-store'

import type { AnnouncementEntry } from '../announcements-timeline'
import { NotificationDialog } from '../notification-dialog'

beforeAll(() => {
  i18next.addResourceBundle('en', 'translation', {
    'Notification Center': 'Notification Center',
    'Latest platform updates and notices': 'Latest platform updates',
    Notice: 'Notice',
    Tickets: 'Tickets',
    'System Announcements': 'System Announcements',
    Close: 'Close',
    "Don't show again today": "Don't show again today",
    'Ticket Support Center': 'Ticket Support Center',
    'Ticket Records': 'Ticket Records',
    'Go to Tickets': 'Go to Tickets',
    'No ticket records yet': 'No ticket records yet',
    'No unread ticket messages right now':
      'No unread ticket messages right now',
    'No system announcements': 'No system announcements',
    Official: 'Official',
    Warning: 'Warning',
  })
})

const ANNOUNCEMENTS: AnnouncementEntry[] = [
  {
    id: 1,
    type: 'warning',
    content: '**最新公告** 这是第一条，应默认展开。',
    extra: '关于计费调整',
    publishDate: '2026-12-21T14:22:00+08:00',
  },
  {
    id: 2,
    type: 'default',
    content:
      '# 第二条公告标题\n\n这是第二条公告的完整正文，内容足够长，超过标题截取上限，因此收起时正文不应出现在文档中，只有标题前缀可见。',
    extra: '',
    publishDate: '2026-12-20T13:27:00+08:00',
  },
]

function renderDialog(
  overrides: Partial<React.ComponentProps<typeof NotificationDialog>> = {}
) {
  const root = createRootRoute()
  const tickets = createRoute({
    getParentRoute: () => root,
    path: '/tickets',
    component: () => <div>tickets page</div>,
  })
  const ticketsId = createRoute({
    getParentRoute: () => root,
    path: '/tickets/$ticketId',
    component: () => <div>ticket detail</div>,
  })
  const router = createRouter({
    routeTree: root.addChildren([tickets, ticketsId]),
    history: createMemoryHistory({ initialEntries: ['/tickets'] }),
  })
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  const props: React.ComponentProps<typeof NotificationDialog> = {
    open: true,
    onOpenChange: vi.fn(),
    unreadCount: 3,
    activeTab: 'announcements',
    onTabChange: vi.fn(),
    notice: '',
    announcements: ANNOUNCEMENTS,
    unreadNoticeCount: 0,
    unreadAnnouncementsCount: 2,
    unreadTicketCount: 1,
    loading: false,
    ...overrides,
  }
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
      <NotificationDialog {...props} />
    </QueryClientProvider>
  )
  return props
}

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  useAuthStore.getState().auth.setUser(null)
})

describe('NotificationDialog 系统公告时间线', () => {
  it('默认展开最新一条公告，其余收起', async () => {
    renderDialog()
    const dialog = await screen.findByRole('dialog')
    // 最新一条（按 publishDate 倒序）应展开，正文可见。
    expect(
      within(dialog).getByText('这是第一条，应默认展开。', { exact: false })
    ).toBeVisible()
    // 第二条 extra 为空，标题应取正文去掉 markdown 后的前缀。
    expect(
      within(dialog).getByText('第二条公告标题', { exact: false })
    ).toBeVisible()
    expect(
      within(dialog).queryByText('因此收起时正文不应出现在文档中', {
        exact: false,
      })
    ).not.toBeInTheDocument()
  })

  it('点击展开按钮会折叠当前项', async () => {
    renderDialog()
    const dialog = await screen.findByRole('dialog')
    const firstToggle = within(dialog).getByRole('button', {
      expanded: true,
    })
    await userEvent.click(firstToggle)
    expect(
      within(dialog).queryByText('这是第一条，应默认展开。', { exact: false })
    ).not.toBeInTheDocument()
  })

  it('公告正文按 markdown 渲染（粗体变成 strong）', async () => {
    renderDialog()
    const dialog = await screen.findByRole('dialog')
    const strong = within(dialog).getByText('最新公告')
    expect(strong.tagName).toBe('STRONG')
  })
})

describe('NotificationDialog 页签未读气泡', () => {
  it('各页签在有未读时显示数量气泡', async () => {
    renderDialog()
    const dialog = await screen.findByRole('dialog')
    const announcementsTab = within(dialog).getByRole('tab', {
      name: /System Announcements/,
    })
    expect(within(announcementsTab).getByText('2')).toBeVisible()
    const ticketsTab = within(dialog).getByRole('tab', { name: /Tickets/ })
    expect(within(ticketsTab).getByText('1')).toBeVisible()
    // 通知页签未读为 0，不应出现气泡数字。
    const noticeTab = within(dialog).getByRole('tab', { name: /Notice/ })
    expect(within(noticeTab).queryByText('0')).not.toBeInTheDocument()
  })
})
