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
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, test, vi } from 'vitest'

import { AlertAnnouncementDialog } from '../alert-announcement-dialog'

const statusState = vi.hoisted(() => ({
  value: {
    status: {
      announcements_enabled: true,
      announcements: [] as Record<string, unknown>[],
    },
  },
}))

vi.mock('@/hooks/use-status', () => ({
  useStatus: () => statusState.value,
}))

const WARNING_ANNOUNCEMENT = {
  content: 'Tonight 23:00 database maintenance',
  type: 'warning',
  publishDate: '2026-12-07T10:00:00Z',
}

function setAnnouncements(announcements: Record<string, unknown>[]) {
  statusState.value = {
    status: { announcements_enabled: true, announcements },
  }
}

describe('AlertAnnouncementDialog', () => {
  beforeEach(() => {
    window.localStorage.clear()
    setAnnouncements([])
  })

  test('interrupts the user for a warning announcement', async () => {
    setAnnouncements([WARNING_ANNOUNCEMENT])
    render(<AlertAnnouncementDialog />)

    expect(
      await screen.findByText('Important announcement')
    ).toBeInTheDocument()
    expect(
      screen.getByText('Tonight 23:00 database maintenance')
    ).toBeInTheDocument()
  })

  test('leaves routine announcements to the notification bell', () => {
    setAnnouncements([{ ...WARNING_ANNOUNCEMENT, type: 'default' }])
    render(<AlertAnnouncementDialog />)

    expect(screen.queryByText('Important announcement')).not.toBeInTheDocument()
  })

  test('shows the newest alert when several are published', async () => {
    setAnnouncements([
      {
        content: 'Older outage',
        type: 'error',
        publishDate: '2026-12-01T10:00:00Z',
      },
      {
        content: 'Newer outage',
        type: 'error',
        publishDate: '2026-12-06T10:00:00Z',
      },
    ])
    render(<AlertAnnouncementDialog />)

    expect(await screen.findByText('Newer outage')).toBeInTheDocument()
    expect(screen.queryByText('Older outage')).not.toBeInTheDocument()
  })

  test('stays dismissed after the user acknowledges it', async () => {
    setAnnouncements([WARNING_ANNOUNCEMENT])
    const user = userEvent.setup()
    const { unmount } = render(<AlertAnnouncementDialog />)

    await user.click(await screen.findByRole('button', { name: 'Got it' }))
    await waitFor(() => {
      expect(
        screen.queryByText('Important announcement')
      ).not.toBeInTheDocument()
    })

    unmount()
    render(<AlertAnnouncementDialog />)
    expect(screen.queryByText('Important announcement')).not.toBeInTheDocument()
  })
})
