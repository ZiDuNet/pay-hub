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

export function WalletBalanceCard(props: WalletBalanceCardProps) {
  const { t } = useTranslation()
  const { currency } = useSystemConfig()

  if (props.loading) {
    return (
      <div className='flex flex-col gap-4'>
        <Skeleton className='h-56 rounded-2xl' />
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
        className='relative isolate flex flex-col overflow-hidden rounded-2xl p-5 shadow-lg sm:p-7'
        style={{
          backgroundImage:
            'radial-gradient(120% 90% at 85% 0%, var(--wallet-card-glow), transparent 55%), linear-gradient(140deg, var(--wallet-card-from) 0%, var(--wallet-card-to) 100%)',
          color: 'var(--wallet-card-ink)',
        }}
      >
        {/* 网格纹理 */}
        <div
          aria-hidden='true'
          className='pointer-events-none absolute inset-0 opacity-[0.14]'
          style={{
            backgroundImage:
              'linear-gradient(to right, var(--wallet-card-grid) 1px, transparent 1px), linear-gradient(to bottom, var(--wallet-card-grid) 1px, transparent 1px)',
            backgroundSize: '32px 32px',
          }}
        />
        {/* 左上角柔光 */}
        <div
          aria-hidden='true'
          className='pointer-events-none absolute -top-24 -right-16 size-64 rounded-full opacity-30 blur-3xl'
          style={{ background: 'var(--wallet-card-glow)' }}
        />

        <div className='relative flex flex-col'>
          <div className='flex items-center justify-between gap-3'>
            <div className='flex items-center gap-2 text-[11px] font-semibold tracking-[0.18em] uppercase opacity-75'>
              <WalletCards className='size-3.5' aria-hidden='true' />
              {t('Available Balance')}
            </div>
            <span className='rounded-full border border-black/10 bg-white/25 px-2 py-0.5 text-[10px] font-semibold tracking-wider backdrop-blur-sm'>
              {currency?.quotaDisplayType === 'CNY' ? 'CNY' : 'USD'}
            </span>
          </div>

          <div className='mt-6 font-mono text-[2rem] leading-none font-bold tracking-tight break-all tabular-nums sm:text-[2.75rem]'>
            {formatQuota(props.user?.quota ?? 0)}
          </div>
          <div
            className='mt-2 font-mono text-xs tabular-nums'
            style={{ color: 'var(--wallet-card-ink-muted)' }}
          >
            {balanceHint(
              props.user?.quota ?? 0,
              currency?.quotaDisplayType,
              currency?.usdExchangeRate
            )}
          </div>

          <div
            className='mt-9 flex items-center justify-between gap-3 border-t pt-4 text-[11px]'
            style={{
              borderColor:
                'color-mix(in oklch, var(--wallet-card-ink) 16%, transparent)',
              color: 'var(--wallet-card-ink-muted)',
            }}
          >
            <span className='flex items-center gap-2'>
              <span className='size-1.5 rounded-full bg-emerald-500' />
              {t('Remaining quota')}
            </span>
            <span className='font-mono tracking-wider'>•••• •••• ••••</span>
          </div>
        </div>
      </div>

      <div className='bg-card grid grid-cols-2 gap-3 rounded-2xl border p-5 shadow-sm'>
        {stats.map((item) => (
          <div key={item.label} className='flex min-w-0 items-center gap-2.5'>
            <span className='bg-primary/10 text-primary flex size-10 shrink-0 items-center justify-center rounded-xl'>
              <item.icon className='size-4' aria-hidden='true' />
            </span>
            <div className='min-w-0'>
              <div className='text-muted-foreground truncate text-[11px] font-medium tracking-wider uppercase'>
                {item.label}
              </div>
              <div className='text-foreground truncate font-mono text-lg font-semibold tabular-nums'>
                {item.value}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
