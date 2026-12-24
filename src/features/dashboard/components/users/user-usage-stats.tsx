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
import { Activity, Coins, Cpu, Users } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { toIntlLocale } from '@/i18n/languages'
import { formatQuotaWithCurrency } from '@/lib/currency'
import { formatCompactNumber, formatNumber } from '@/lib/format'

import type { UsageTotals } from '../../lib'
import { StatCard } from '../ui/stat-card'

interface UserUsageStatsProps {
  today: UsageTotals
  cumulative: UsageTotals
  loading?: boolean
}

/**
 * 用户统计页顶部的 KPI 卡组：所选区间 消费 / Token / 请求 / 活跃用户。
 * 每个值同时给出「全部时间」对照，方便一眼看出当前区间量级是否异常。
 * 随上方时间筛选（1/7/14/29 天、昨天）联动。
 */
export function UserUsageStats(props: UserUsageStatsProps) {
  const { t, i18n } = useTranslation()
  const locale = toIntlLocale(i18n.resolvedLanguage || i18n.language)

  const cards = [
    {
      key: 'period-cost',
      title: t('Period Cost'),
      value: formatQuotaWithCurrency(props.today.quota),
      description: `${t('All-time')}: ${formatQuotaWithCurrency(props.cumulative.quota)}`,
      icon: Coins,
      tone: 'accent-1' as const,
    },
    {
      key: 'period-tokens',
      title: t('Period Tokens'),
      value: formatCompactNumber(props.today.tokenUsed, locale),
      description: `${t('All-time')}: ${formatCompactNumber(props.cumulative.tokenUsed, locale)}`,
      icon: Cpu,
      tone: 'accent-2' as const,
    },
    {
      key: 'period-requests',
      title: t('Period Requests'),
      value: formatNumber(props.today.count, locale),
      description: `${t('All-time')}: ${formatNumber(props.cumulative.count, locale)}`,
      icon: Activity,
      tone: 'accent-3' as const,
    },
    {
      key: 'active-users',
      title: t('Active Users in Period'),
      value: formatNumber(props.today.activeUsers, locale),
      description: `${t('All-time')}: ${formatNumber(props.cumulative.activeUsers, locale)}`,
      icon: Users,
      tone: 'accent-1' as const,
    },
  ]

  return (
    <div className='grid gap-3 sm:grid-cols-2 xl:grid-cols-4'>
      {cards.map((card) => (
        <StatCard
          key={card.key}
          title={card.title}
          value={card.value}
          description={card.description}
          icon={card.icon}
          tone={card.tone}
          loading={props.loading}
          compactMobile
        />
      ))}
    </div>
  )
}
