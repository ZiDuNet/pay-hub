import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { getPricing } from '../../../pricing/api'
import { useGroupModels } from '../use-group-models'

vi.mock('../../../pricing/api', () => ({
  getPricing: vi.fn(),
}))

function createWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return function Wrapper(props: { children: ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>
        {props.children}
      </QueryClientProvider>
    )
  }
}

describe('useGroupModels', () => {
  beforeEach(() => {
    vi.mocked(getPricing).mockResolvedValue({
      success: true,
      data: [
        {
          model_name: 'gpt-6.2-sol',
          enable_groups: ['OpenAI-Plus', 'CMB-Openai'],
        },
        {
          model_name: 'deepseek-flash',
          enable_groups: ['CMB-Openai', '国内模型-标准'],
        },
        { model_name: 'no-group-model', enable_groups: [] },
      ],
    } as never)
  })

  it('groups models by their enabled groups', async () => {
    const { result } = renderHook(() => useGroupModels(), {
      wrapper: createWrapper(),
    })

    await waitFor(() => expect(result.current.size).toBe(3))

    expect(result.current.get('CMB-Openai')).toEqual([
      'deepseek-flash',
      'gpt-6.2-sol',
    ])
    expect(result.current.get('OpenAI-Plus')).toEqual(['gpt-6.2-sol'])
    expect(result.current.get('国内模型-标准')).toEqual(['deepseek-flash'])
  })

  it('skips models without any group', async () => {
    const { result } = renderHook(() => useGroupModels(), {
      wrapper: createWrapper(),
    })

    await waitFor(() => expect(result.current.size).toBeGreaterThan(0))

    for (const models of result.current.values()) {
      expect(models).not.toContain('no-group-model')
    }
  })
})
