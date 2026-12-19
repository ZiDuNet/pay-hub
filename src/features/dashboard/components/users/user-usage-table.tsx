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
import { ArrowDown, ArrowUp, ChevronsUpDown, Users } from 'lucide-react'
import { useMemo, useState } from 'react'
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

import type { UserUsageRow } from '../../lib'

type SortKey =
  | 'username'
  | 'todayTokens'
  | 'todayRequests'
  | 'todayQuota'
  | 'totalTokens'
  | 'totalRequests'
  | 'totalQuota'

interface UserUsageTableProps {
  rows: UserUsageRow[]
  loading?: boolean
}

type SortDirection = 'asc' | 'desc'

const SKELETON_KEYS = ['a', 'b', 'c', 'd', 'e', 'f'] as const

const SORT_COLUMNS: { key: SortKey; labelKey: string }[] = [
  { key: 'todayTokens', labelKey: 'Today Tokens' },
  { key: 'todayRequests', labelKey: 'Today Requests' },
  { key: 'todayQuota', labelKey: 'Today Cost' },
  { key: 'totalTokens', labelKey: 'Total Tokens' },
  { key: 'totalRequests', labelKey: 'Total Requests' },
  { key: 'totalQuota', labelKey: 'Total Cost' },
]

/** 依据排序键取出用于比较的数值（用户名单独处理）。 */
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

function SortIcon(props: {
  active: boolean
  direction: SortDirection
}): React.ReactElement {
  if (!props.active) {
    return <ChevronsUpDown className='size-3' aria-hidden='true' />
  }
  if (props.direction === 'desc') {
    return <ArrowDown className='size-3' aria-hidden='true' />
  }
  return <ArrowUp className='size-3' aria-hidden='true' />
}

export function UserUsageTable(props: UserUsageTableProps) {
  const { t, i18n } = useTranslation()
  const locale = toIntlLocale(i18n.resolvedLanguage || i18n.language)
  const [sortKey, setSortKey] = useState<SortKey>('totalTokens')
  const [sortDirection, setSortDirection] = useState<SortDirection>('desc')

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
              <TableHead className='min-w-32'>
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
              <TableHead className='min-w-40'>{t('Top Models')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {sortedRows.map((row) => {
              const totalModelTokens = row.topModels.reduce(
                (sum, model) => sum + model.tokenUsed,
                0
              )
              return (
                <TableRow key={row.key}>
                  <TableCell className='font-medium'>{row.username}</TableCell>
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
                    <div className='flex flex-col gap-1 text-xs'>
                      {row.topModels.length === 0 ? (
                        <span className='text-muted-foreground'>—</span>
                      ) : (
                        row.topModels.map((model) => {
                          const share =
                            totalModelTokens > 0
                              ? Math.round(
                                  (model.tokenUsed / totalModelTokens) * 100
                                )
                              : 0
                          return (
                            <span
                              key={model.modelName}
                              className='flex items-center justify-between gap-2'
                            >
                              <span className='max-w-40 truncate'>
                                {model.modelName}
                              </span>
                              <span className='text-muted-foreground tabular-nums'>
                                {formatCompactNumber(model.tokenUsed, locale)}
                                {share > 0 ? ` · ${share}%` : ''}
                              </span>
                            </span>
                          )
                        })
                      )}
                    </div>
                  </TableCell>
                </TableRow>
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
          {t('Today vs. all-time tokens per user')}
        </span>
      </div>
      {body}
    </div>
  )
}
