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
import { Activity, BarChart3, WalletCards } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { IconBadge, type IconBadgeTone } from '@/components/ui/icon-badge'
import { Skeleton } from '@/components/ui/skeleton'
import { useSystemConfig } from '@/hooks/use-system-config'
import { formatPaymentAmount, formatUsdAmount } from '@/lib/currency'
import { formatQuota, quotaUnitsToUsd } from '@/lib/format'

import type { UserWalletData } from '../types'

interface WalletStatsCardProps {
  user: UserWalletData | null
  loading?: boolean
}

/**
 * Secondary figure under the main balance.
 *
 * When the wallet already displays USD the primary number *is* the USD amount,
 * so the hint flips to the CNY equivalent instead of repeating the same digits.
 */
function balanceHint(
  quota: number,
  displayType: string | undefined,
  exchangeRate: number | undefined
): string {
  const usd = quotaUnitsToUsd(quota)
  if (displayType === 'USD') {
    return formatPaymentAmount(usd * (exchangeRate || 1))
  }
  return formatUsdAmount(usd)
}

export function WalletStatsCard(props: WalletStatsCardProps) {
  const { t } = useTranslation()
  const { currency } = useSystemConfig()
  if (props.loading) {
    return (
      <div className='grid grid-cols-3 divide-x overflow-hidden rounded-xl border'>
        {['balance', 'usage', 'requests'].map((key) => (
          <div key={key} className='min-w-0 px-2.5 py-2.5 sm:px-5 sm:py-4'>
            <Skeleton className='h-3.5 w-full' />
            <Skeleton className='mt-2 h-6 w-full sm:h-7' />
            <Skeleton className='mt-1.5 hidden h-3.5 w-24 md:block' />
          </div>
        ))}
      </div>
    )
  }

  const stats: {
    label: string
    value: string
    hint?: string
    description: string
    icon: typeof WalletCards
    tone: IconBadgeTone
  }[] = [
    {
      label: t('Current Balance'),
      value: formatQuota(props.user?.quota ?? 0),
      // Quota is denominated in USD upstream; keep the raw figure reachable so
      // users can reconcile it against model pricing.
      hint: balanceHint(
        props.user?.quota ?? 0,
        currency?.quotaDisplayType,
        currency?.usdExchangeRate
      ),
      description: t('Remaining quota'),
      icon: WalletCards,
      tone: 'success',
    },
    {
      label: t('Total Usage'),
      value: formatQuota(props.user?.used_quota ?? 0),
      hint: balanceHint(
        props.user?.used_quota ?? 0,
        currency?.quotaDisplayType,
        currency?.usdExchangeRate
      ),
      description: t('Total consumed quota'),
      icon: BarChart3,
      tone: 'info',
    },
    {
      label: t('API Requests'),
      value: (props.user?.request_count ?? 0).toLocaleString(),
      description: t('Total requests made'),
      icon: Activity,
      tone: 'chart-4',
    },
  ]

  return (
    <div className='grid grid-cols-3 divide-x overflow-hidden rounded-xl border'>
      {stats.map((item) => (
        <div key={item.label} className='min-w-0 px-2.5 py-2.5 sm:px-5 sm:py-4'>
          <div className='flex items-center gap-1.5 sm:gap-2.5'>
            <IconBadge tone={item.tone} size='stat'>
              <item.icon />
            </IconBadge>
            <div className='text-muted-foreground truncate text-[11px] font-medium tracking-wider uppercase sm:text-xs'>
              {item.label}
            </div>
          </div>

          <div className='text-foreground mt-1.5 font-mono text-sm font-bold tracking-tight break-all tabular-nums sm:mt-2.5 sm:text-2xl'>
            {item.value}
          </div>
          {item.hint ? (
            <div className='text-muted-foreground/80 mt-1 font-mono text-[11px] tabular-nums'>
              {item.hint}
            </div>
          ) : null}
          <div className='text-muted-foreground/60 mt-1 hidden text-xs md:block'>
            {item.description}
          </div>
        </div>
      ))}
    </div>
  )
}
