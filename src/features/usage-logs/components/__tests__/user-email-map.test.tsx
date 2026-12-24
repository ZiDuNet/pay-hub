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
import { cleanup, render, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { getUsers } from '@/features/users/api'
import { useAuthStore } from '@/stores/auth-store'

import { UsageLogsProvider } from '../usage-logs-provider'

vi.mock('@/features/users/api', () => ({
  getUsers: vi.fn(),
}))

const mockedGetUsers = vi.mocked(getUsers)

/** 读 users 邮箱映射 hook 行为的小探针组件。 */
function EmailProbe() {
  return null
}

async function renderProvider(children: React.ReactNode = <EmailProbe />) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  render(
    <QueryClientProvider client={client}>
      <UsageLogsProvider>{children}</UsageLogsProvider>
    </QueryClientProvider>
  )
  return client
}

describe('UsageLogsProvider 用户邮箱映射', () => {
  beforeEach(() => {
    mockedGetUsers.mockReset()
    useAuthStore.setState(useAuthStore.getInitialState(), true)
  })

  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
  })

  it('管理员视图下按 id 汇总 email，供用户列展示', async () => {
    useAuthStore.getState().auth.setUser({ id: 1, username: 'admin', role: 10 })
    mockedGetUsers.mockResolvedValue({
      success: true,
      data: {
        items: [
          { id: 7, username: 'alice', email: 'alice@example.com' },
          { id: 9, username: 'bob', email: 'bob@example.com' },
        ],
        total: 2,
      },
    } as never)

    const client = await renderProvider()

    await waitFor(async () => {
      const map = client.getQueryData<Map<number, string>>([
        'usage-logs',
        'user-emails',
      ])
      expect(map?.get(7)).toBe('alice@example.com')
      expect(map?.get(9)).toBe('bob@example.com')
    })
    expect(mockedGetUsers).toHaveBeenCalled()
  })

  it('普通用户视图不请求用户列表', async () => {
    useAuthStore.getState().auth.setUser({ id: 2, username: 'user', role: 1 })
    await renderProvider()
    // 给 React Query 一个 tick
    await new Promise((r) => setTimeout(r, 0))
    expect(mockedGetUsers).not.toHaveBeenCalled()
  })
})
