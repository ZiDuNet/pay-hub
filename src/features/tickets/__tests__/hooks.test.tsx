import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { useAuthStore } from '@/stores/auth-store'

import { fetchUnreadCounts } from '../api'
import { useUnreadTickets } from '../hooks'

vi.mock('../api', () => ({
  fetchUnreadCounts: vi.fn(async () => ({ admin: 0, user: 0 })),
  fetchTickets: vi.fn(),
  fetchAdminTickets: vi.fn(),
  fetchTicket: vi.fn(),
  createTicket: vi.fn(),
  deleteTicket: vi.fn(),
  postTicketMessage: vi.fn(),
  updateTicketStatus: vi.fn(),
  uploadTicketAttachment: vi.fn(),
}))

const mockedFetchUnreadCounts = vi.mocked(fetchUnreadCounts)

function createWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return function wrapper(props: { children: ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>
        {props.children}
      </QueryClientProvider>
    )
  }
}

function setSignedIn(signedIn: boolean) {
  if (signedIn) {
    useAuthStore.getState().auth.setBundle({
      access_token: 'access',
      token_type: 'Bearer',
      access_expires_at: 2_000_000_000,
      user: { id: 1, username: 'test-user', role: 1 },
      session: {
        sid: 'session-a',
        current: true,
        login_method: 'password',
        ip: '',
        user_agent: '',
        created_at: 1,
        last_active_at: 1,
        expires_at: 2_000_000_000,
      },
    })
    return
  }
  useAuthStore.getState().auth.reset('complete')
}

describe('useUnreadTickets', () => {
  beforeEach(() => {
    mockedFetchUnreadCounts.mockClear()
  })

  afterEach(() => {
    useAuthStore.getState().auth.reset('idle')
  })

  it('does not request the unread endpoint for anonymous visitors', async () => {
    setSignedIn(false)

    const { result } = renderHook(() => useUnreadTickets(), {
      wrapper: createWrapper(),
    })

    expect(result.current).toEqual({ admin: 0, user: 0 })
    await act(async () => {})
    expect(mockedFetchUnreadCounts).not.toHaveBeenCalled()
  })

  it('loads the unread counts once signed in', async () => {
    setSignedIn(true)
    mockedFetchUnreadCounts.mockResolvedValue({ admin: 1, user: 2 })

    const { result } = renderHook(() => useUnreadTickets(), {
      wrapper: createWrapper(),
    })

    await waitFor(() => expect(result.current).toEqual({ admin: 1, user: 2 }))
    expect(mockedFetchUnreadCounts).toHaveBeenCalledTimes(1)
  })
})
