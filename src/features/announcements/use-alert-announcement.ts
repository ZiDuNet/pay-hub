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
import { useCallback, useMemo, useState } from 'react'

import { getAnnouncementKey } from '@/hooks/use-notifications'
import { useStatus } from '@/hooks/use-status'

/**
 * Announcement types that interrupt the user. Routine announcements stay in the
 * notification bell; only outages and warnings are worth a blocking dialog.
 */
const ALERT_TYPES = new Set(['warning', 'error'])

const DISMISSED_STORAGE_KEY = 'new-api:dismissed-alert-announcement'

export type AlertAnnouncement = {
  key: string
  type: string
  content: string
  extra?: string
  publishDate?: string
}

function readDismissedKey(): string {
  try {
    return window.localStorage.getItem(DISMISSED_STORAGE_KEY) ?? ''
  } catch {
    // Private mode or blocked storage: treat every alert as undismissed.
    return ''
  }
}

function writeDismissedKey(key: string) {
  try {
    window.localStorage.setItem(DISMISSED_STORAGE_KEY, key)
  } catch {
    // Ignore: the in-memory state still prevents repeat dialogs this session.
  }
}

/**
 * Returns the newest unacknowledged warning/error announcement.
 *
 * Identity uses the same key as the notification bell, so acknowledging an
 * alert here also keeps the unread badge consistent, and editing an
 * announcement (new content or date) surfaces it again.
 */
export function useAlertAnnouncement() {
  const { status } = useStatus()
  const [dismissedKey, setDismissedKey] = useState(readDismissedKey)

  const latest = useMemo<AlertAnnouncement | null>(() => {
    const list = (status?.announcements ?? []) as Record<string, unknown>[]
    const alerts = list.filter((item) => ALERT_TYPES.has(String(item.type)))
    if (alerts.length === 0) return null

    const sorted = [...alerts].sort((a, b) => {
      const left = Date.parse(String(a.publishDate ?? '')) || 0
      const right = Date.parse(String(b.publishDate ?? '')) || 0
      return right - left
    })

    const item = sorted[0]
    const key = getAnnouncementKey(item)
    if (!key) return null

    return {
      key,
      type: String(item.type),
      content: String(item.content ?? ''),
      extra: item.extra ? String(item.extra) : undefined,
      publishDate: item.publishDate ? String(item.publishDate) : undefined,
    }
  }, [status?.announcements])

  const dismiss = useCallback(() => {
    if (!latest?.key) return
    setDismissedKey(latest.key)
    writeDismissedKey(latest.key)
  }, [latest?.key])

  const announcement = latest && latest.key !== dismissedKey ? latest : null

  return { announcement, dismiss }
}
