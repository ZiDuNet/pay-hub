import { Link } from '@tanstack/react-router'
import { Plus, Ticket as TicketIcon } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { SectionPageLayout } from '@/components/layout'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'

import { TicketCreateDialog } from './components/ticket-create-dialog'
import { TICKET_CATEGORY_LABEL, TICKET_STATUS_META, useTickets } from './hooks'

/**
 * 「我的工单」列表。
 *
 * 不做分页：单用户的工单量很小，一次拉全量更简单，筛选交给状态标签。
 */
export function TicketsPage() {
  const { t } = useTranslation()
  const tickets = useTickets()
  const [creating, setCreating] = useState(false)
  const [statusFilter, setStatusFilter] = useState<
    'all' | 'open' | 'answered' | 'closed'
  >('all')

  const visible = useMemo(() => {
    const rows = tickets.data ?? []
    if (statusFilter === 'all') return rows
    return rows.filter((ticket) => ticket.status === statusFilter)
  }, [tickets.data, statusFilter])

  return (
    <>
      <SectionPageLayout>
        <SectionPageLayout.Title>{t('My tickets')}</SectionPageLayout.Title>
        <SectionPageLayout.Actions>
          <Button size='sm' onClick={() => setCreating(true)}>
            <Plus className='h-4 w-4' />
            {t('New ticket')}
          </Button>
        </SectionPageLayout.Actions>
        <SectionPageLayout.Content>
          <div className='space-y-3'>
            <div className='flex flex-wrap gap-1.5'>
              {(['all', 'open', 'answered', 'closed'] as const).map((key) => (
                <Button
                  key={key}
                  size='sm'
                  variant={statusFilter === key ? 'default' : 'outline'}
                  onClick={() => setStatusFilter(key)}
                >
                  {key === 'all'
                    ? t('All')
                    : t(TICKET_STATUS_META[key].labelKey)}
                </Button>
              ))}
            </div>

            {tickets.isPending && (
              <div className='space-y-2'>
                <Skeleton className='h-20 w-full' />
                <Skeleton className='h-20 w-full' />
              </div>
            )}

            {!tickets.isPending && visible.length === 0 && (
              <Empty>
                <EmptyHeader>
                  <EmptyMedia variant='icon'>
                    <TicketIcon />
                  </EmptyMedia>
                  <EmptyTitle>{t('No tickets yet')}</EmptyTitle>
                  <EmptyDescription>
                    {t('Describe the problem and we will get back to you.')}
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            )}

            {visible.map((ticket) => {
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
                          {ticket.unreadForUser && (
                            <span className='bg-primary size-2 shrink-0 rounded-full' />
                          )}
                        </div>
                        <div className='text-muted-foreground mt-0.5 text-xs'>
                          #{ticket.id} ·{' '}
                          {t(TICKET_CATEGORY_LABEL[ticket.category])}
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

      <TicketCreateDialog open={creating} onOpenChange={setCreating} />
    </>
  )
}
