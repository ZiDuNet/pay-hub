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
import { Link } from '@tanstack/react-router'
import type { TFunction } from 'i18next'
import { Bell, Megaphone, Ticket as TicketIcon } from 'lucide-react'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'

import { AnnouncementsTimeline } from '@/components/announcements-timeline'
import { Dialog } from '@/components/dialog'
import { RichContent } from '@/components/rich-content'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  TICKET_STATUS_META,
  sortByUpdated,
  useAdminTickets,
  useTickets,
} from '@/features/tickets/hooks'
import { ROLE } from '@/lib/roles'
import { formatDateTimeObject } from '@/lib/time'
import { cn } from '@/lib/utils'
import { useAuthStore } from '@/stores/auth-store'

/** 弹窗内容区固定高度：没有内容时也不塌缩，避免弹窗大小跳变。 */
const TAB_CONTENT_CLASS = 'mt-2 h-[min(56vh,30rem)] flex-none shrink-0'

interface AnnouncementItem {
  id?: number | string
  type?: string
  content?: string
  extra?: string
  publishDate?: string | Date
}

type NotificationTab = 'notice' | 'announcements' | 'tickets'

interface NotificationDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  unreadCount: number
  activeTab: NotificationTab
  onTabChange: (tab: NotificationTab) => void
  notice: string
  announcements: AnnouncementItem[]
  unreadNoticeCount?: number
  unreadAnnouncementsCount?: number
  unreadTicketCount?: number
  loading: boolean
  className?: string
}

/** 页签上的未读数量气泡；0 时不显示。 */
function TabCountBadge({ count }: { count: number }) {
  if (count <= 0) return null
  return (
    <Badge
      variant='secondary'
      className='h-4 min-w-4 justify-center rounded-full px-1 text-[10px] font-semibold tabular-nums'
    >
      {count > 99 ? '99+' : count}
    </Badge>
  )
}

function EmptyState({
  icon,
  title,
  description,
}: {
  icon: React.ReactNode
  title: string
  description?: string
}) {
  return (
    <Empty className='h-full min-h-48 border-0 p-4'>
      <EmptyHeader>
        <EmptyMedia variant='icon'>{icon}</EmptyMedia>
        <EmptyTitle>{title}</EmptyTitle>
        {description ? (
          <EmptyDescription>{description}</EmptyDescription>
        ) : null}
      </EmptyHeader>
    </Empty>
  )
}

/** 通知页签：系统通知正文（原通知渠道，保持 markdown 渲染）。 */
function NoticeContent(props: {
  notice: string
  loading: boolean
  t: TFunction
}) {
  if (props.loading) {
    return (
      <EmptyState
        icon={<Bell />}
        title={props.t('Loading...')}
        description={props.t('Latest platform updates and notices')}
      />
    )
  }

  if (!props.notice) {
    return (
      <EmptyState
        icon={<Bell />}
        title={props.t('No announcements at this time')}
      />
    )
  }

  return (
    <ScrollArea className='h-full pr-3'>
      <RichContent breaks mode='markdown' content={props.notice} />
    </ScrollArea>
  )
}

/**
 * 工单页签：顶部一个「工单支持中心」入口 + 历史工单记录。
 * 只展示用户侧 / 管理员侧未读的工单；点链接可进入详情。
 */
function TicketsContent(props: { t: TFunction }) {
  const t = props.t
  const user = useAuthStore((state) => state.auth.user)
  const isAdmin = (user?.role ?? 0) >= ROLE.ADMIN
  const signedIn = Boolean(user)

  const mine = useTickets(undefined, signedIn)
  const adminList = useAdminTickets(undefined, isAdmin)

  const unread = useMemo(() => {
    const merged = new Map<number, NonNullable<typeof mine.data>[number]>()
    for (const ticket of mine.data ?? []) {
      if (ticket.unreadForUser) merged.set(ticket.id, ticket)
    }
    if (isAdmin) {
      for (const ticket of adminList.data ?? []) {
        if (ticket.unreadForAdmin) merged.set(ticket.id, ticket)
      }
    }
    return sortByUpdated([...merged.values()])
  }, [mine.data, adminList.data, isAdmin])

  const pending =
    signedIn && (mine.isPending || (isAdmin && adminList.isPending))

  let ticketsBody: React.ReactNode
  if (pending) {
    ticketsBody = (
      <EmptyState
        icon={<TicketIcon />}
        title={t('Loading...')}
        description={t('Latest platform updates and notices')}
      />
    )
  } else if (unread.length === 0) {
    ticketsBody = (
      <EmptyState
        icon={<TicketIcon />}
        title={t('No ticket records yet')}
        description={t('New tickets and replies will show up here')}
      />
    )
  } else {
    ticketsBody = (
      <ScrollArea className='h-full pr-1'>
        <div className='flex flex-col gap-1'>
          {unread.map((ticket) => {
            const meta = TICKET_STATUS_META[ticket.status]
            return (
              <Link
                key={ticket.id}
                to='/tickets/$ticketId'
                params={{ ticketId: String(ticket.id) }}
                className='hover:bg-muted/60 flex flex-col gap-1 rounded-md border px-2.5 py-2 transition-colors'
              >
                <div className='flex items-center gap-2'>
                  <span className='bg-primary size-1.5 shrink-0 rounded-full' />
                  <span className='min-w-0 flex-1 truncate text-sm font-medium'>
                    {ticket.title}
                  </span>
                  <span
                    className={cn(
                      'shrink-0 rounded-full px-1.5 py-0.5 text-[11px] font-medium',
                      meta.className
                    )}
                  >
                    {t(meta.labelKey)}
                  </span>
                </div>
                <div className='text-muted-foreground flex items-center gap-2 pl-3.5 text-xs'>
                  <span>#{ticket.id}</span>
                  <span>
                    {formatDateTimeObject(new Date(ticket.updatedAt))}
                  </span>
                </div>
              </Link>
            )
          })}
        </div>
      </ScrollArea>
    )
  }

  return (
    <div className='flex h-full flex-col gap-3'>
      <div className='bg-muted/30 flex items-center gap-3 rounded-lg border px-3 py-3'>
        <span className='bg-background text-muted-foreground flex size-9 shrink-0 items-center justify-center rounded-full border'>
          <TicketIcon className='size-4' />
        </span>
        <div className='min-w-0 flex-1'>
          <div className='text-sm font-medium'>
            {t('Ticket Support Center')}
          </div>
          <div className='text-muted-foreground truncate text-xs'>
            {unread.length > 0
              ? t('You have {{count}} unread ticket updates', {
                  count: unread.length,
                })
              : t('No unread ticket messages right now')}
          </div>
        </div>
        <Button
          size='sm'
          variant='outline'
          className='shrink-0'
          render={<Link to='/tickets' />}
        >
          {t('Go to Tickets')}
        </Button>
      </div>

      <div className='text-muted-foreground flex items-center gap-1.5 text-xs font-medium'>
        <TicketIcon className='size-3.5' />
        {t('Ticket Records')} ({unread.length})
      </div>

      <div className='min-h-0 flex-1'>{ticketsBody}</div>
    </div>
  )
}

/**
 * 通知中心弹窗：一个 Dialog + 三个页签（通知 / 工单 / 系统公告）。
 * 触发仍是顶栏的铃铛按钮，未读数量用角标表示。
 *
 * 页签命名对齐运营后台：中间「工单」，最后「系统公告」做时间线式折叠列表。
 * 每个页签在有未读时显示数量气泡。
 */
export function NotificationDialog(props: NotificationDialogProps) {
  const { t } = useTranslation()
  const noticeUnread = props.unreadNoticeCount ?? 0
  const announcementsUnread = props.unreadAnnouncementsCount ?? 0
  const ticketUnread = props.unreadTicketCount ?? 0

  return (
    <Dialog
      open={props.open}
      onOpenChange={props.onOpenChange}
      title={t('Notification Center')}
      description={t('Latest platform updates and notices')}
      contentClassName='sm:max-w-3xl'
      headerClassName='pr-8'
      initialFocus={false}
      trigger={
        <Button
          variant='ghost'
          size='icon'
          className={cn('relative size-9', props.className)}
          aria-label={t('Notifications')}
        >
          <Bell className='size-[1.2rem]' />
          {props.unreadCount > 0 ? (
            <Badge
              variant='destructive'
              className='absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center px-1 text-[10px] font-semibold tabular-nums'
            >
              {props.unreadCount > 99 ? '99+' : props.unreadCount}
            </Badge>
          ) : null}
        </Button>
      }
      footer={
        <div className='flex items-center gap-2'>
          <Button
            size='sm'
            variant='outline'
            onClick={() => props.onOpenChange(false)}
          >
            {t("Don't show again today")}
          </Button>
          <Button size='sm' onClick={() => props.onOpenChange(false)}>
            {t('Close')}
          </Button>
        </div>
      }
      footerClassName='sm:justify-end'
    >
      <Tabs
        value={props.activeTab}
        onValueChange={props.onTabChange as (value: string) => void}
      >
        <TabsList className='grid w-full grid-cols-3'>
          <TabsTrigger value='notice' className='gap-1.5'>
            <Bell className='size-3.5' />
            {t('Notice')}
            <TabCountBadge count={noticeUnread} />
          </TabsTrigger>
          <TabsTrigger value='tickets' className='gap-1.5'>
            <TicketIcon className='size-3.5' />
            {t('Tickets')}
            <TabCountBadge count={ticketUnread} />
          </TabsTrigger>
          <TabsTrigger value='announcements' className='gap-1.5'>
            <Megaphone className='size-3.5' />
            {t('System Announcements')}
            <TabCountBadge count={announcementsUnread} />
          </TabsTrigger>
        </TabsList>

        <TabsContent value='notice' className={TAB_CONTENT_CLASS}>
          <NoticeContent notice={props.notice} loading={props.loading} t={t} />
        </TabsContent>

        <TabsContent value='tickets' className={TAB_CONTENT_CLASS}>
          <TicketsContent t={t} />
        </TabsContent>

        <TabsContent value='announcements' className={TAB_CONTENT_CLASS}>
          <AnnouncementsTimeline
            announcements={props.announcements}
            loading={props.loading}
            t={t}
          />
        </TabsContent>
      </Tabs>
    </Dialog>
  )
}
