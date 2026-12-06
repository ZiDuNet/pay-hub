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
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { STATUS_QUERY_KEY, type StatusData } from '@/lib/status-query'

import { formatAddress } from '../../lib/format-address'
import { ApiAddressesPanel } from '../api-addresses-panel'

let client: QueryClient

beforeEach(() => {
  localStorage.clear()
  client = new QueryClient({
    defaultOptions: { queries: { enabled: false, retry: false } },
  })
})

afterEach(() => {
  cleanup()
  client.clear()
  localStorage.clear()
})

function renderPanel(status: StatusData) {
  client.setQueryData(STATUS_QUERY_KEY, status)
  return render(
    <QueryClientProvider client={client}>
      <ApiAddressesPanel />
    </QueryClientProvider>
  )
}

describe('formatAddress', () => {
  it('normalises the trailing segment in both directions', () => {
    expect(formatAddress('https://api.example.com', 'v1')).toBe(
      'https://api.example.com/v1'
    )
    expect(formatAddress('https://api.example.com/v1', 'root')).toBe(
      'https://api.example.com'
    )
    expect(formatAddress('https://api.example.com/v1/', 'root')).toBe(
      'https://api.example.com'
    )
    expect(formatAddress('https://api.example.com/gateway/v1/', 'v1')).toBe(
      'https://api.example.com/gateway/v1'
    )
  })
})

it('renders configured addresses as pills in /v1 form and copies the shown URL', async () => {
  const user = userEvent.setup()
  const writeText = vi.spyOn(navigator.clipboard, 'writeText')
  renderPanel({
    server_address: 'https://console.example.com',
    api_info_enabled: true,
    api_info: [
      {
        route: 'Global',
        description: 'Worldwide access',
        url: 'https://api.example.com',
        color: 'blue',
      },
      {
        route: 'Asia',
        description: 'Regional access',
        url: 'https://asia.example.com/gateway/v1/',
        color: 'green',
      },
    ],
  })

  const list = screen.getByRole('list', { name: 'API Addresses' })
  const rows = within(list).getAllByRole('listitem')
  expect(rows).toHaveLength(2)
  expect(rows[0]).toHaveTextContent('Global')
  expect(within(rows[0]).getByText('https://api.example.com/v1')).toBeVisible()
  expect(rows[1]).toHaveTextContent('Asia')
  expect(
    within(rows[1]).getByText('https://asia.example.com/gateway/v1')
  ).toBeVisible()
  expect(writeText).not.toHaveBeenCalled()

  await user.click(
    within(rows[0]).getByRole('button', {
      name: 'Copy API URL: https://api.example.com/v1',
    })
  )
  expect(writeText).toHaveBeenCalledWith('https://api.example.com/v1')
})

it('switches every address between root and /v1 form', async () => {
  const user = userEvent.setup()
  renderPanel({
    api_info: [
      { route: 'Global', description: '', url: 'https://api.example.com/v1', color: 'blue' },
    ],
  })

  expect(screen.getByText('https://api.example.com/v1')).toBeVisible()

  await user.click(screen.getByRole('button', { name: 'Root address' }))
  expect(screen.getByText('https://api.example.com')).toBeVisible()
  expect(screen.queryByText('https://api.example.com/v1')).not.toBeInTheDocument()

  await user.click(screen.getByRole('button', { name: '/v1' }))
  expect(screen.getByText('https://api.example.com/v1')).toBeVisible()
})

it.each([
  {
    status: { api_info: [], server_address: 'https://gateway.example.com' },
    label: 'Default API address',
    expected: 'https://gateway.example.com/v1',
  },
  {
    status: { api_info: [] },
    label: 'Current domain',
    expected: `${window.location.origin}/v1`,
  },
  {
    status: {
      api_info_enabled: false,
      api_info: [
        { route: 'Hidden', description: 'Disabled', url: 'https://hidden.example.com', color: 'blue' },
      ],
      server_address: 'https://gateway.example.com',
    },
    label: 'Default API address',
    expected: 'https://gateway.example.com/v1',
  },
])(
  'falls back to $label when no configured addresses are available',
  ({ status, label, expected }) => {
    renderPanel(status)

    const list = screen.getByRole('list', { name: 'API Addresses' })
    expect(within(list).getAllByRole('listitem')).toHaveLength(1)
    expect(within(list).getByText(label)).toBeVisible()
    expect(within(list).getByText(expected)).toBeVisible()
    expect(
      within(list).getByRole('button', { name: `Copy API URL: ${expected}` })
    ).toBeVisible()
  }
)

it('follows configuration changes without remounting', async () => {
  renderPanel({
    api_info: [
      { route: 'Regional', description: '', url: 'https://old.example.com', color: 'blue' },
    ],
  })
  expect(screen.getByText('https://old.example.com/v1')).toBeVisible()

  act(() => {
    client.setQueryData(STATUS_QUERY_KEY, {
      api_info: [
        { route: 'Replacement', description: '', url: 'https://new.example.com', color: 'green' },
      ],
    })
  })

  expect(await screen.findByText('https://new.example.com/v1')).toBeVisible()
  expect(screen.queryByText('https://old.example.com/v1')).not.toBeInTheDocument()
})
