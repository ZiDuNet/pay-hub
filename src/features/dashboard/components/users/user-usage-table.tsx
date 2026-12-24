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
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  Users,
} from 'lucide-react'
import { Fragment, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { IconBadge } from '@/components/ui/icon-badge'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { toIntlLocale } from '@/i18n/languages'
import { formatQuotaWithCurrency } from '@/lib/currency'
import { formatCompactNumber, formatNumber } from '@/lib/format'
import { cn } from '@/lib/utils'

import type {
  DimensionStat,
  PeriodDetail,
  UserUsageDetail,
  UserUsageRow,
} from '../../lib'

type SortKey =
  | 'username'
  | 'todayTokens'
  | 'todayRequests'
  | 'todayQuota'
  | 'totalTokens'
  | 'totalRequests'
  | 'totalQuota'

type SortDirection = 'asc' | 'desc'

interface UserUsageTableProps {
  rows: UserUsageRow[]
  details: Map<string, UserUsageDetail>
  loading?: boolean
}

const SKELETON_KEYS = ['a', 'b', 'c', 'd', 'e', 'f'] as const

const SORT_COLUMNS: { key: SortKey; labelKey: string }[] = [
  { key: 'todayTokens', labelKey: 'Period Tokens' },
  { key: 'todayRequests', labelKey: 'Period Requests' },
  { key: 'todayQuota', labelKey: 'Period Cost' },
  { key: 'totalTokens', labelKey: 'All-time Tokens' },
  { key: 'totalRequests', labelKey: 'All-time Requests' },
  { key: 'totalQuota', labelKey: 'All-time Cost' },
]

/** 表头 + 数据列总数（用户名 + 6 排序列 + 趋势列），供展开行的 colSpan 使用。 */
const COLUMN_COUNT = 1 + SORT_COLUMNS.length + 1

function sortValue(row: UserUsageRow, key: SortKey): number {
  switch (key) {
    case 'todayTokens':
      return row.today?.tokenUsed ?? 0
    case 'todayRequests':
      return row.today?.count ?? 0
    case 'todayQuota':
      return row.today?.quota ?? 0
    case 'totalTokens':
      return row.tokenUsed
    case 'totalRequests':
      return row.count
    case 'totalQuota':
      return row.quota
    default:
      return 0
  }
}

function SortIcon(props: { active: boolean; direction: SortDirection }) {
  if (!props.active) {
    return (
      <span className='inline-block size-3' aria-hidden='true'>
        <ArrowDown className='size-3 opacity-0' />
      </span>
    )
  }
  if (props.direction === 'desc') {
    return <ArrowDown className='size-3' aria-hidden='true' />
  }
  return <ArrowUp className='size-3' aria-hidden='true' />
}

/** 单个维度（模型/分组/渠道）的明细列：名称 + token + 请求 + 消费。 */
function DimensionColumn(props: {
  title: string
  items: DimensionStat[]
  locale: Intl.LocalesArgument
}) {
  const { t } = useTranslation()
  return (
    <div className='min-w-0'>
      <div className='text-muted-foreground mb-1.5 text-[11px] font-medium tracking-wide uppercase'>
        {props.title}
      </div>
      {props.items.length === 0 ? (
        <div className='text-muted-foreground text-xs'>—</div>
      ) : (
        <div className='space-y-1.5'>
          {props.items.map((item) => (
            <div key={item.name} className='flex flex-col gap-0.5'>
              <div className='flex items-center justify-between gap-2'>
                <span
                  className='min-w-0 flex-1 truncate text-xs'
                  title={item.name}
                >
                  {item.name}
                </span>
                <span className='text-xs font-medium tabular-nums'>
                  {formatCompactNumber(item.tokenUsed, props.locale)}
                </span>
              </div>
              <div className='text-muted-foreground flex items-center justify-between gap-2 text-[11px] tabular-nums'>
                <span>
                  {formatNumber(item.count, props.locale)} {t('requests')}
                </span>
                <span>{formatQuotaWithCurrency(item.quota)}</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function PeriodDetails(props: {
  today: PeriodDetail
  cumulative: PeriodDetail
  locale: Intl.LocalesArgument
}) {
  const { t } = useTranslation()
  const [scope, setScope] = useState<'today' | 'cumulative'>('today')
  const detail = scope === 'today' ? props.today : props.cumulative

  return (
    <div className='bg-muted/20 rounded-lg p-3'>
      <div className='mb-3 flex items-center gap-2'>
        <div className='bg-muted inline-flex h-7 rounded-lg border p-0.5'>
          <button
            type='button'
            onClick={() => setScope('today')}
            className={cn(
              'rounded-md px-2.5 text-xs font-medium transition-colors',
              scope === 'today'
                ? 'bg-background text-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            {t('Period')}
          </button>
          <button
            type='button'
            onClick={() => setScope('cumulative')}
            className={cn(
              'rounded-md px-2.5 text-xs font-medium transition-colors',
              scope === 'cumulative'
                ? 'bg-background text-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            {t('All-time')}
          </button>
        </div>
      </div>
      <div className='grid gap-4 sm:grid-cols-2 xl:grid-cols-3'>
        <DimensionColumn
          title={t('By Model')}
          items={detail.models}
          locale={props.locale}
        />
        <DimensionColumn
          title={t('By Group')}
          items={detail.groups}
          locale={props.locale}
        />
        <DimensionColumn
          title={t('By Channel')}
          items={detail.channels}
          locale={props.locale}
        />
      </div>
    </div>
  )
}

export function UserUsageTable(props: UserUsageTableProps) {
  const { t, i18n } = useTranslation()
  const locale = toIntlLocale(i18n.resolvedLanguage || i18n.language)
  const [sortKey, setSortKey] = useState<SortKey>('totalTokens')
  const [sortDirection, setSortDirection] = useState<SortDirection>('desc')
  const [expanded, setExpanded] = useState<Set<string>>(new Set())

  const sortedRows = useMemo(() => {
    const factor = sortDirection === 'desc' ? -1 : 1
    return [...props.rows].sort((a, b) => {
      if (sortKey === 'username') {
        return factor * -a.username.localeCompare(b.username)
      }
      return factor * (sortValue(a, sortKey) - sortValue(b, sortKey))
    })
  }, [props.rows, sortKey, sortDirection])

  const toggleSort = (key: SortKey) => {
    if (key === sortKey) {
      setSortDirection((prev) => (prev === 'desc' ? 'asc' : 'desc'))
      return
    }
    setSortKey(key)
    setSortDirection('desc')
  }

  const toggleExpanded = (key: string) => {
    setExpanded((prev) => {
      const next = new Set(prev)
      if (next.has(key)) {
        next.delete(key)
      } else {
        next.add(key)
      }
      return next
    })
  }

  const headButtonClass = (active: boolean) =>
    cn(
      'inline-flex items-center gap-1 whitespace-nowrap transition-colors',
      active ? 'text-foreground' : 'text-muted-foreground hover:text-foreground'
    )

  const usernameActive = sortKey === 'username'

  let body: React.ReactNode
  if (props.loading) {
    body = (
      <div className='space-y-2 p-4'>
        {SKELETON_KEYS.map((key) => (
          <Skeleton key={key} className='h-8 w-full' />
        ))}
      </div>
    )
  } else if (sortedRows.length === 0) {
    body = (
      <div className='text-muted-foreground py-12 text-center text-sm'>
        {t('No data available')}
      </div>
    )
  } else {
    body = (
      <div className='overflow-x-auto'>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className='w-28 max-w-28'>
                <button
                  type='button'
                  onClick={() => toggleSort('username')}
                  className={headButtonClass(usernameActive)}
                >
                  {t('Username')}
                  <SortIcon active={usernameActive} direction={sortDirection} />
                </button>
              </TableHead>
              {SORT_COLUMNS.map((column) => {
                const active = sortKey === column.key
                return (
                  <TableHead key={column.key} className='text-right'>
                    <button
                      type='button'
                      onClick={() => toggleSort(column.key)}
                      className={headButtonClass(active)}
                    >
                      {t(column.labelKey)}
                      <SortIcon active={active} direction={sortDirection} />
                    </button>
                  </TableHead>
                )
              })}
              <TableHead className='w-56'>{t('Top Model')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {sortedRows.map((row) => {
              const isOpen = expanded.has(row.key)
              const detail = props.details.get(row.key)
              const topModel = row.topModels[0]
              return (
                <Fragment key={row.key}>
                  <TableRow
                    className='cursor-pointer'
                    onClick={() => toggleExpanded(row.key)}
                    aria-expanded={isOpen}
                  >
                    <TableCell className='max-w-28 font-medium'>
                      <span className='flex min-w-0 items-center gap-1.5'>
                        {isOpen ? (
                          <ChevronDown
                            className='text-muted-foreground size-4 shrink-0'
                            aria-hidden='true'
                          />
                        ) : (
                          <ChevronRight
                            className='text-muted-foreground size-4 shrink-0'
                            aria-hidden='true'
                          />
                        )}
                        <span className='truncate' title={row.username}>
                          {row.username}
                        </span>
                      </span>
                    </TableCell>
                    <TableCell className='text-right tabular-nums'>
                      {formatCompactNumber(row.today?.tokenUsed ?? 0, locale)}
                    </TableCell>
                    <TableCell className='text-right tabular-nums'>
                      {formatNumber(row.today?.count ?? 0, locale)}
                    </TableCell>
                    <TableCell className='text-right tabular-nums'>
                      {formatQuotaWithCurrency(row.today?.quota ?? 0)}
                    </TableCell>
                    <TableCell className='text-right font-medium tabular-nums'>
                      {formatCompactNumber(row.tokenUsed, locale)}
                    </TableCell>
                    <TableCell className='text-right tabular-nums'>
                      {formatNumber(row.count, locale)}
                    </TableCell>
                    <TableCell className='text-right tabular-nums'>
                      {formatQuotaWithCurrency(row.quota)}
                    </TableCell>
                    <TableCell>
                      {topModel ? (
                        <span
                          className='text-muted-foreground block max-w-56 truncate text-xs'
                          title={topModel.modelName}
                        >
                          {topModel.modelName}
                        </span>
                      ) : (
                        <span className='text-muted-foreground text-xs'>—</span>
                      )}
                    </TableCell>
                  </TableRow>
                  {isOpen && (
                    <TableRow className='hover:bg-transparent'>
                      <TableCell colSpan={COLUMN_COUNT} className='p-0'>
                        {detail ? (
                          <div className='px-3 pt-1 pb-3 sm:px-5'>
                            <PeriodDetails
                              today={detail.today}
                              cumulative={detail.cumulative}
                              locale={locale}
                            />
                          </div>
                        ) : null}
                      </TableCell>
                    </TableRow>
                  )}
                </Fragment>
              )
            })}
          </TableBody>
        </Table>
      </div>
    )
  }

  return (
    <div className='overflow-hidden rounded-lg border'>
      <div className='flex w-full items-center gap-2 border-b px-3 py-2 sm:px-5 sm:py-3'>
        <IconBadge tone='chart-3' size='sm'>
          <Users />
        </IconBadge>
        <div className='text-sm font-semibold'>{t('User Usage Overview')}</div>
        <span className='text-muted-foreground text-xs'>
          {t('Click a row to see per-model, group and channel usage')}
        </span>
      </div>
      {body}
    </div>
  )
}
