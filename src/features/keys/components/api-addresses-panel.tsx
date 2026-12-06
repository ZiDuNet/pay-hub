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
import { useTranslation } from 'react-i18next'
import { useState } from 'react'

import { CopyButton } from '@/components/copy-button'
import { Skeleton } from '@/components/ui/skeleton'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { useApiInfo } from '@/features/dashboard/hooks/use-status-data'
import { useStatus } from '@/hooks/use-status'
import { cn } from '@/lib/utils'

import { formatAddress, type AddressForm } from '../lib/format-address'

type ApiAddressesPanelProps = {
  className?: string
}

/**
 * Inline list of the gateway base URLs shown above the key table, with the same
 * root / `/v1` switch the legacy console offered.
 */
export function ApiAddressesPanel(props: ApiAddressesPanelProps) {
  const { t } = useTranslation()
  const { status, loading } = useStatus()
  const { items } = useApiInfo()
  const [form, setForm] = useState<AddressForm>('v1')

  const serverAddress =
    (typeof status?.server_address === 'string' &&
      status.server_address.trim()) ||
    ''
  const addresses = items.length
    ? items
    : [
        {
          url: serverAddress || window.location.origin,
          route: serverAddress ? t('Default API address') : t('Current domain'),
          description: '',
        },
      ]

  if (loading && addresses.length === 0) {
    return (
      <div className={cn('flex flex-wrap gap-1.5', props.className)}>
        {[0, 1, 2].map((index) => (
          <Skeleton key={index} className='h-8 w-56 rounded-full' />
        ))}
      </div>
    )
  }

  return (
    <div
      className={cn(
        'flex flex-wrap items-center gap-x-3 gap-y-2',
        props.className
      )}
    >
      <span className='text-muted-foreground shrink-0 text-xs font-medium'>
        {t('API Address')}
      </span>

      <ToggleGroup
        value={[form]}
        onValueChange={(value) => {
          // Re-pressing the active item keeps it selected.
          if (value.length) setForm(value[0] as AddressForm)
        }}
        aria-label={t('Address format')}
        variant='outline'
        size='sm'
        className='shrink-0'
      >
        <ToggleGroupItem value='root'>{t('Root address')}</ToggleGroupItem>
        <ToggleGroupItem value='v1' className='font-mono'>
          /v1
        </ToggleGroupItem>
      </ToggleGroup>

      <div
        role='list'
        aria-label={t('API Addresses')}
        className='flex min-w-0 flex-wrap gap-1.5'
      >
        {addresses.map((address) => {
          const displayUrl = formatAddress(address.url, form)
          return (
            <div
              key={address.url}
              role='listitem'
              className='bg-background/60 flex max-w-full items-center gap-1.5 rounded-full border py-1 pr-1 pl-2.5'
            >
              <span className='text-muted-foreground shrink-0 text-[11px] font-medium'>
                {address.route}
              </span>
              <code className='min-w-0 text-xs break-all select-text'>
                {displayUrl}
              </code>
              <CopyButton
                value={displayUrl}
                size='sm'
                tooltip={t('Copy API URL')}
                aria-label={`${t('Copy API URL')}: ${displayUrl}`}
              />
            </div>
          )
        })}
      </div>
    </div>
  )
}
