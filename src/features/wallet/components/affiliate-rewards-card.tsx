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
import { ChevronDown, Share2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { CopyButton } from '@/components/copy-button'
import { Button } from '@/components/ui/button'
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible'
import { IconBadge } from '@/components/ui/icon-badge'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { formatQuota } from '@/lib/format'
import { cn } from '@/lib/utils'

import type { UserWalletData } from '../types'

interface AffiliateRewardsCardProps {
  user: UserWalletData | null
  affiliateLink: string
  onTransfer: () => void
  complianceConfirmed?: boolean
  loading?: boolean
}

/**
 * 推荐计划卡片。
 *
 * 默认收起，只显示一行摘要（待确认金额 + 展开箭头）——它不是每次来账户页
 * 都要看的内容，折叠后把视觉重心留给余额和充值。
 */
export function AffiliateRewardsCard(props: AffiliateRewardsCardProps) {
  const { t } = useTranslation()

  if (props.loading) {
    return (
      <div className='bg-card rounded-2xl border p-4'>
        <Skeleton className='h-5 w-40' />
        <Skeleton className='mt-2 h-4 w-56' />
      </div>
    )
  }

  const hasRewards = (props.user?.aff_quota ?? 0) > 0

  return (
    <Collapsible>
      <div className='bg-card rounded-2xl border'>
        <CollapsibleTrigger
          render={
            <button
              type='button'
              className='hover:bg-muted/40 flex w-full items-center gap-3 rounded-2xl px-4 py-3.5 text-left transition-colors'
            />
          }
        >
          <IconBadge tone='chart-3'>
            <Share2 />
          </IconBadge>
          <div className='min-w-0 flex-1'>
            <div className='truncate text-sm font-semibold'>
              {t('Referral Program')}
            </div>
            <div className='text-muted-foreground truncate text-xs'>
              {t(
                'Earn rewards when users join through your referral link. Transfer accumulated rewards to your balance anytime.'
              )}
            </div>
          </div>
          <div className='hidden shrink-0 text-right sm:block'>
            <div className='text-muted-foreground text-[10px] font-medium tracking-wider uppercase'>
              {t('Pending')}
            </div>
            <div className='text-sm font-semibold tabular-nums'>
              {formatQuota(props.user?.aff_quota ?? 0)}
            </div>
          </div>
          <ChevronDown
            aria-hidden='true'
            className={cn(
              'text-muted-foreground size-4 shrink-0 transition-transform'
            )}
          />
        </CollapsibleTrigger>

        <CollapsibleContent>
          <div className='flex flex-col gap-4 border-t px-4 py-4'>
            <div className='grid grid-cols-3 gap-2 text-center'>
              {[
                [t('Pending'), formatQuota(props.user?.aff_quota ?? 0)],
                [
                  t('Total Earned'),
                  formatQuota(props.user?.aff_history_quota ?? 0),
                ],
                [t('Invites'), String(props.user?.aff_count ?? 0)],
              ].map(([label, value]) => (
                <div key={label}>
                  <div className='text-muted-foreground truncate text-[10px] font-medium tracking-wider uppercase'>
                    {label}
                  </div>
                  <div className='mt-0.5 truncate text-sm font-semibold tabular-nums'>
                    {value}
                  </div>
                </div>
              ))}
            </div>

            <div className='flex items-center gap-2'>
              <Input
                value={props.affiliateLink}
                readOnly
                className='border-muted bg-background/70 h-9 min-w-0 flex-1 font-mono text-xs'
              />
              <CopyButton
                value={props.affiliateLink}
                variant='outline'
                className='bg-background size-9 shrink-0'
                iconClassName='size-4'
                tooltip={t('Copy referral link')}
                aria-label={t('Copy referral link')}
              />
              {hasRewards && (
                <Button
                  onClick={props.onTransfer}
                  disabled={!props.complianceConfirmed}
                  className='h-9 shrink-0 px-3'
                  size='sm'
                >
                  {t('Transfer to Balance')}
                </Button>
              )}
            </div>

            {!props.complianceConfirmed ? (
              <p className='text-muted-foreground text-xs'>
                {t(
                  'Referral reward transfer is disabled until the administrator confirms compliance terms.'
                )}
              </p>
            ) : null}
          </div>
        </CollapsibleContent>
      </div>
    </Collapsible>
  )
}
