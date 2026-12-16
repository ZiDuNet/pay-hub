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

import { Skeleton } from '@/components/ui/skeleton'
import { useSystemConfig } from '@/hooks/use-system-config'
import { formatPaymentAmount, formatUsdAmount } from '@/lib/currency'
import { formatQuota, quotaUnitsToUsd } from '@/lib/format'

import type { UserWalletData } from '../types'

interface WalletBalanceCardProps {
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

/** 余额卡的深色渐变底，带一点主色光晕（纯装饰）。 */
const CARD_BACKGROUND =
  'radial-gradient(circle at 82% 14%, color-mix(in oklch, var(--primary) 55%, transparent), transparent 62%), linear-gradient(135deg, oklch(0.24 0.03 260) 0%, oklch(0.18 0.02 260) 55%, oklch(0.14 0.015 260) 100%)'

export function WalletBalanceCard(props: WalletBalanceCardProps) {
  const { t } = useTranslation()
  const { currency } = useSystemConfig()

  if (props.loading) {
    return (
      <div className='flex flex-col gap-4'>
        <Skeleton className='h-52 rounded-2xl' />
        <Skeleton className='h-20 rounded-2xl' />
      </div>
    )
  }

  const stats: {
    label: string
    value: string
    icon: typeof WalletCards
  }[] = [
    {
      label: t('Total Usage'),
      value: formatQuota(props.user?.used_quota ?? 0),
      icon: BarChart3,
    },
    {
      label: t('API Requests'),
      value: (props.user?.request_count ?? 0).toLocaleString(),
      icon: Activity,
    },
  ]

  return (
    <div className='flex flex-col gap-4'>
      <div
        className='relative overflow-hidden rounded-2xl p-5 text-white shadow-sm sm:p-6'
        style={{ backgroundImage: CARD_BACKGROUND }}
      >
        <div
          aria-hidden='true'
          className='pointer-events-none absolute inset-0 opacity-[0.16]'
          style={{
            backgroundImage:
              'linear-gradient(to right, rgba(255,255,255,0.6) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.6) 1px, transparent 1px)',
            backgroundSize: '28px 28px',
          }}
        />
        <div className='relative'>
          <div className='flex items-center gap-2 text-[11px] font-medium tracking-[0.16em] text-white/70 uppercase'>
            <WalletCards className='size-3.5' aria-hidden='true' />
            {t('Available Balance')}
          </div>

          <div className='mt-4 font-mono text-3xl font-bold tracking-tight break-all tabular-nums sm:text-4xl'>
            {formatQuota(props.user?.quota ?? 0)}
          </div>
          <div className='mt-1.5 font-mono text-xs text-white/60 tabular-nums'>
            {balanceHint(
              props.user?.quota ?? 0,
              currency?.quotaDisplayType,
              currency?.usdExchangeRate
            )}
          </div>

          <div className='mt-8 flex items-center gap-2 text-[11px] text-white/50'>
            <span className='size-1.5 rounded-full bg-emerald-400' />
            {t('Remaining quota')}
          </div>
        </div>
      </div>

      <div className='bg-card grid grid-cols-2 gap-3 rounded-2xl border p-4'>
        {stats.map((item) => (
          <div key={item.label} className='flex min-w-0 items-center gap-2.5'>
            <span className='bg-muted text-muted-foreground flex size-8 shrink-0 items-center justify-center rounded-lg'>
              <item.icon className='size-4' aria-hidden='true' />
            </span>
            <div className='min-w-0'>
              <div className='text-muted-foreground truncate text-[11px] font-medium tracking-wider uppercase'>
                {item.label}
              </div>
              <div className='text-foreground truncate font-mono text-sm font-semibold tabular-nums'>
                {item.value}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
