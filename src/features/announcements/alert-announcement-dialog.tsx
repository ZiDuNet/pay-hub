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
import { CircleAlert, TriangleAlert } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Dialog } from '@/components/dialog'
import { RichContent } from '@/components/rich-content'
import { Button } from '@/components/ui/button'
import { formatDateTimeObject } from '@/lib/time'
import { cn } from '@/lib/utils'

import { useAlertAnnouncement } from './use-alert-announcement'

/**
 * Blocks the screen once per warning/error announcement. Routine
 * announcements stay in the notification bell; only outages and maintenance
 * warnings are allowed to interrupt.
 */
export function AlertAnnouncementDialog() {
  const { t } = useTranslation()
  const { announcement, dismiss } = useAlertAnnouncement()

  if (!announcement) return null

  const isError = announcement.type === 'error'
  const Icon = isError ? CircleAlert : TriangleAlert
  const publishedAt = announcement.publishDate
    ? new Date(announcement.publishDate)
    : null
  const publishedLabel =
    publishedAt && !Number.isNaN(publishedAt.getTime())
      ? formatDateTimeObject(publishedAt)
      : undefined

  return (
    <Dialog
      open
      onOpenChange={(nextOpen) => {
        if (!nextOpen) dismiss()
      }}
      title={
        <span className='flex items-center gap-2'>
          <Icon
            aria-hidden='true'
            className={cn(
              'size-4 shrink-0',
              isError ? 'text-destructive' : 'text-amber-500'
            )}
          />
          {t('Important announcement')}
        </span>
      }
      description={publishedLabel}
      contentClassName='max-w-lg'
      footer={
        <Button onClick={dismiss}>{t('Got it')}</Button>
      }
    >
      <div className='space-y-3'>
        <div className='text-sm leading-relaxed'>
          <RichContent breaks content={announcement.content} />
        </div>
        {announcement.extra ? (
          <p className='text-muted-foreground text-xs leading-relaxed'>
            <RichContent breaks content={announcement.extra} />
          </p>
        ) : null}
      </div>
    </Dialog>
  )
}
