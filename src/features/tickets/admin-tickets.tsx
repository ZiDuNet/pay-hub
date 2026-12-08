import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { SectionPageLayout } from '@/components/layout'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import {
  TICKET_CATEGORIES,
  TICKET_STATUSES,
  type TicketCategory,
  type TicketStatus,
} from '@/features/tickets/api'
import {
  TICKET_CATEGORY_LABEL,
  TICKET_STATUS_META,
  useAdminTickets,
} from '@/features/tickets/hooks'
import { formatQuota } from '@/lib/format'
import { cn } from '@/lib/utils'

/**
 * 工单管理列表。
 *
 * 详情复用 `/tickets/$ticketId`——后端已按角色放行管理员访问任意工单，
 * 前端不必再造一个详情页。
 */
export function AdminTicketsPage() {
  const { t } = useTranslation()
  const [status, setStatus] = useState<TicketStatus | 'all'>('all')
  const [category, setCategory] = useState<TicketCategory | 'all'>('all')

  const tickets = useAdminTickets({
    ...(status === 'all' ? {} : { status }),
    ...(category === 'all' ? {} : { category }),
  })

  return (
    <SectionPageLayout>
      <SectionPageLayout.Title>{t('Support Tickets')}</SectionPageLayout.Title>
      <SectionPageLayout.Content>
        <div className='space-y-3'>
          <div className='flex flex-wrap gap-1.5'>
            <FilterButton
              active={status === 'all'}
              label={t('All')}
              onClick={() => setStatus('all')}
            />
            {TICKET_STATUSES.map((key) => (
              <FilterButton
                key={key}
                active={status === key}
                label={t(TICKET_STATUS_META[key].labelKey)}
                onClick={() => setStatus(key)}
              />
            ))}
            <span className='text-muted-foreground self-center px-1 text-xs'>
              |
            </span>
            <FilterButton
              active={category === 'all'}
              label={t('All categories')}
              onClick={() => setCategory('all')}
            />
            {TICKET_CATEGORIES.map((key) => (
              <FilterButton
                key={key}
                active={category === key}
                label={t(TICKET_CATEGORY_LABEL[key])}
                onClick={() => setCategory(key)}
              />
            ))}
          </div>

          {tickets.isPending && (
            <div className='space-y-2'>
              <Skeleton className='h-20 w-full' />
              <Skeleton className='h-20 w-full' />
              <Skeleton className='h-20 w-full' />
            </div>
          )}

          {!tickets.isPending && (tickets.data ?? []).length === 0 && (
            <p className='text-muted-foreground py-10 text-center text-sm'>
              {t('No tickets match these filters')}
            </p>
          )}

          {(tickets.data ?? []).map((ticket) => {
            const meta = TICKET_STATUS_META[ticket.status]

            return (
              <Link
                key={ticket.id}
                to='/tickets/$ticketId'
                params={{ ticketId: String(ticket.id) }}
                className='block'
              >
                <Card className='hover:border-foreground/20 transition-colors'>
                  <CardContent className='flex flex-wrap items-center gap-3 py-4'>
                    <span
                      className={cn(
                        'rounded-full px-2 py-0.5 text-xs font-medium',
                        meta.className
                      )}
                    >
                      {t(meta.labelKey)}
                    </span>

                    <div className='min-w-0 flex-1'>
                      <div className='flex items-center gap-2'>
                        <span className='truncate text-sm font-medium'>
                          {ticket.title}
                        </span>
                        {ticket.unreadForAdmin && (
                          <span className='bg-primary size-2 shrink-0 rounded-full' />
                        )}
                      </div>
                      <div className='text-muted-foreground mt-0.5 flex flex-wrap items-center gap-x-2 text-xs'>
                        <span>#{ticket.id}</span>
                        <span>{ticket.username}</span>
                        {ticket.userInfo?.quota != null && (
                          <span className='font-medium text-foreground/80'>
                            {formatQuota(ticket.userInfo.quota)}
                          </span>
                        )}
                        {ticket.userInfo?.group && (
                          <span className='rounded bg-muted px-1'>
                            {ticket.userInfo.group}
                          </span>
                        )}
                        <span>{t(TICKET_CATEGORY_LABEL[ticket.category])}</span>
                      </div>
                    </div>

                    <span className='text-muted-foreground shrink-0 text-xs tabular-nums'>
                      {new Date(ticket.updatedAt).toLocaleString()}
                    </span>
                  </CardContent>
                </Card>
              </Link>
            )
          })}
        </div>
      </SectionPageLayout.Content>
    </SectionPageLayout>
  )
}

function FilterButton(props: {
  active: boolean
  label: string
  onClick: () => void
}) {
  return (
    <button
      type='button'
      onClick={props.onClick}
      className={cn(
        'rounded-full border px-2.5 py-1 text-xs transition-colors',
        props.active
          ? 'border-primary bg-primary text-primary-foreground'
          : 'border-border text-muted-foreground hover:border-foreground/30 hover:text-foreground'
      )}
    >
      {props.label}
    </button>
  )
}
