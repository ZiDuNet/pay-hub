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
import type { TFunction } from 'i18next'
import { ChevronDown } from 'lucide-react'
import { useMemo, useState } from 'react'

import { RichContent } from '@/components/rich-content'
import { Badge } from '@/components/ui/badge'
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty'
import { ScrollArea } from '@/components/ui/scroll-area'
import { formatDateTimeObject } from '@/lib/time'
import { cn } from '@/lib/utils'

export interface AnnouncementEntry {
  id?: number | string
  type?: string
  content?: string
  extra?: string
  publishDate?: string | Date
}

/** 公告类型 → 徽标文案与配色（官方公告用中性色）。 */
function announcementTypeMeta(type?: string): {
  labelKey: string
  className: string
} | null {
  switch (type) {
    case 'warning':
      return {
        labelKey: 'Warning',
        className: 'border-warning/40 text-warning bg-warning/10',
      }
    case 'error':
      return {
        labelKey: 'Important',
        className: 'border-destructive/40 text-destructive bg-destructive/10',
      }
    case 'success':
      return {
        labelKey: 'Resolved',
        className: 'border-success/40 text-success bg-success/10',
      }
    case 'ongoing':
      return {
        labelKey: 'Ongoing',
        className: 'border-info/40 text-info bg-info/10',
      }
    case 'default':
      return {
        labelKey: 'Official',
        className: 'border-border text-muted-foreground bg-muted/40',
      }
    default:
      return null
  }
}

/**
 * 公告标题：优先用后台填写的「额外备注」(extra)；为空时从正文提取一段纯文本
 * 作为标题——去掉 Markdown 标记（#、*、>、`、链接语法等）后截取前若干字，
 * 避免直接把整段正文塞进折叠行。
 */
function announcementTitle(
  item: AnnouncementEntry,
  fallback: string,
  maxChars = 50
): string {
  const extra = (item.extra ?? '').trim()
  if (extra) return extra

  const content = item.content ?? ''
  // 正文以 Markdown 标题开头时，直接用该标题行，避免标题与正文粘在一起。
  const headingMatch = content.match(/^\s{0,3}#{1,6}\s+(.+)$/m)
  if (headingMatch) {
    const heading = headingMatch[1]
      .replaceAll(/[*_~`]/g, '')
      .replaceAll(/\s+/g, ' ')
      .trim()
    if (heading) {
      return heading.length > maxChars
        ? `${heading.slice(0, maxChars)}…`
        : heading
    }
  }

  const raw = content
    .replaceAll(/!\[[^\]]*\]\([^)]*\)/g, '') // 图片
    .replaceAll(/\[([^\]]*)\]\([^)]*\)/g, '$1') // 链接保留文字
    .replaceAll(/^\s{0,3}#{1,6}\s+/gm, '') // 标题井号
    .replaceAll(/^\s{0,3}>\s?/gm, '') // 引用
    .replaceAll(/^\s*[-*+]\s+/gm, '') // 列表符号
    .replaceAll(/[*_~\u0060]/g, '') // 粗体/斜体/删除线/行内代码
    .replaceAll(/\s+/g, ' ')
    .trim()

  if (!raw) return fallback
  return raw.length > maxChars ? `${raw.slice(0, maxChars)}…` : raw
}

function getRelativeTime(publishDate: string | Date, t: TFunction): string {
  if (!publishDate) return ''

  const now = new Date()
  const pubDate = new Date(publishDate)

  if (Number.isNaN(pubDate.getTime())) {
    return typeof publishDate === 'string' ? publishDate : ''
  }

  const diffMs = now.getTime() - pubDate.getTime()
  const diffSeconds = Math.floor(diffMs / 1000)
  const diffMinutes = Math.floor(diffSeconds / 60)
  const diffHours = Math.floor(diffMinutes / 60)
  const diffDays = Math.floor(diffHours / 24)
  const diffWeeks = Math.floor(diffDays / 7)
  const diffMonths = Math.floor(diffDays / 30)
  const diffYears = Math.floor(diffDays / 365)

  if (diffMs < 0) return formatDateTimeObject(pubDate)

  if (diffSeconds < 60) return t('Just now')
  if (diffMinutes < 60) {
    return diffMinutes === 1
      ? t('1 minute ago')
      : t('{{count}} minutes ago', { count: diffMinutes })
  }
  if (diffHours < 24) {
    return diffHours === 1
      ? t('1 hour ago')
      : t('{{count}} hours ago', { count: diffHours })
  }
  if (diffDays < 7) {
    return diffDays === 1
      ? t('1 day ago')
      : t('{{count}} days ago', { count: diffDays })
  }
  if (diffWeeks < 4) {
    return diffWeeks === 1
      ? t('1 week ago')
      : t('{{count}} weeks ago', { count: diffWeeks })
  }
  if (diffMonths < 12) {
    return diffMonths === 1
      ? t('1 month ago')
      : t('{{count}} months ago', { count: diffMonths })
  }
  if (diffYears < 2) return t('1 year ago')

  return formatDateTimeObject(pubDate)
}

function announcementKey(item: AnnouncementEntry): string {
  if (item.id !== undefined && item.id !== null) {
    return `id:${item.id}`
  }
  return JSON.stringify({
    content: item.content ?? '',
    extra: item.extra ?? '',
    publishDate: item.publishDate ?? '',
    type: item.type ?? '',
  })
}

/** 按发布时间倒序，最新在前。 */
function sortByPublishDateDesc(
  items: AnnouncementEntry[]
): AnnouncementEntry[] {
  return [...items].sort((a, b) => {
    const ta = a.publishDate ? new Date(a.publishDate).getTime() : 0
    const tb = b.publishDate ? new Date(b.publishDate).getTime() : 0
    return (Number.isNaN(tb) ? 0 : tb) - (Number.isNaN(ta) ? 0 : ta)
  })
}

export function AnnouncementsTimeline(props: {
  announcements: AnnouncementEntry[]
  loading: boolean
  t: TFunction
}) {
  const t = props.t
  const sorted = useMemo(
    () => sortByPublishDateDesc(props.announcements),
    [props.announcements]
  )

  // 默认只展开最新一条，其余收起。
  const [expandedKey, setExpandedKey] = useState<string | null>(
    sorted.length > 0 ? announcementKey(sorted[0]) : null
  )

  if (props.loading) {
    return (
      <Empty className='h-full min-h-48 border-0 p-4'>
        <EmptyHeader>
          <EmptyMedia variant='icon'>
            <ChevronDown />
          </EmptyMedia>
          <EmptyTitle>{t('Loading...')}</EmptyTitle>
          <EmptyDescription>
            {t('Latest platform updates and notices')}
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    )
  }

  if (sorted.length === 0) {
    return (
      <Empty className='h-full min-h-48 border-0 p-4'>
        <EmptyHeader>
          <EmptyMedia variant='icon'>
            <ChevronDown />
          </EmptyMedia>
          <EmptyTitle>{t('No system announcements')}</EmptyTitle>
        </EmptyHeader>
      </Empty>
    )
  }

  return (
    <ScrollArea className='h-full pr-1'>
      <div className='flex flex-col gap-1.5'>
        {sorted.map((item) => {
          const key = announcementKey(item)
          const isOpen = expandedKey === key
          const publishDate = item.publishDate
            ? new Date(item.publishDate)
            : null
          const relativeTime = publishDate
            ? getRelativeTime(publishDate, t)
            : ''
          const absoluteTime = publishDate
            ? formatDateTimeObject(publishDate)
            : ''
          const typeMeta = announcementTypeMeta(item.type)

          return (
            <div
              key={key}
              className={cn(
                'bg-card/60 rounded-lg border transition-colors',
                isOpen ? 'border-primary/30' : 'hover:border-border'
              )}
            >
              <button
                type='button'
                onClick={() => setExpandedKey(isOpen ? null : key)}
                aria-expanded={isOpen}
                className='flex w-full items-center gap-2 px-3 py-2.5 text-left'
              >
                <span className='min-w-0 flex-1 truncate text-sm font-medium'>
                  {announcementTitle(item, t('System Announcements'))}
                </span>
                {typeMeta ? (
                  <Badge
                    variant='outline'
                    className={cn(
                      'shrink-0 px-1.5 text-[10px] font-normal',
                      typeMeta.className
                    )}
                  >
                    {t(typeMeta.labelKey)}
                  </Badge>
                ) : null}
                <span className='text-muted-foreground shrink-0 text-xs tabular-nums'>
                  {relativeTime ||
                    (absoluteTime ? absoluteTime.slice(0, 10) : '')}
                </span>
                <ChevronDown
                  className={cn(
                    'text-muted-foreground size-4 shrink-0 transition-transform',
                    isOpen && 'rotate-180'
                  )}
                  aria-hidden='true'
                />
              </button>
              {isOpen ? (
                <div className='border-border/60 border-t px-3 pt-3 pb-3'>
                  <div className='text-sm'>
                    <RichContent
                      breaks
                      mode='markdown'
                      content={item.content || ''}
                    />
                  </div>
                  {item.extra && item.content ? (
                    <div className='text-muted-foreground mt-2 text-xs'>
                      <RichContent
                        breaks
                        mode='markdown'
                        content={item.extra}
                      />
                    </div>
                  ) : null}
                  {absoluteTime ? (
                    <div className='text-muted-foreground mt-2 text-xs'>
                      {relativeTime ? `${relativeTime} • ` : null}
                      {absoluteTime}
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
          )
        })}
      </div>
    </ScrollArea>
  )
}
