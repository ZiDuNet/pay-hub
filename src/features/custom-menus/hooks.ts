import { useQuery } from '@tanstack/react-query'

import { fetchCustomMenus } from './api'
import { EMPTY_CUSTOM_MENUS, type CustomMenusConfig } from './types'

export const CUSTOM_MENUS_QUERY_KEY = ['custom-menus'] as const

/**
 * Operator-defined sidebar groups.
 *
 * Failures are non-fatal on purpose: if the extension service is down the
 * sidebar must still render the built-in menu, so the query returns an empty
 * config and suppresses the global error toast.
 */
export function useCustomMenus(): CustomMenusConfig {
  const query = useQuery({
    queryKey: CUSTOM_MENUS_QUERY_KEY,
    queryFn: fetchCustomMenus,
    staleTime: 60_000,
    retry: 1,
    meta: { errorToast: false },
  })

  return query.data ?? EMPTY_CUSTOM_MENUS
}
