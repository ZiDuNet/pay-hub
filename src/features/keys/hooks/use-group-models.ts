import { useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'

import { requireServerSuccess } from '@/lib/server-error-message'

import { getPricing } from '../../pricing/api'

/**
 * 分组 → 可用模型名。
 *
 * 分组的倍率接口只给 `{ ratio, desc }`，没有任何"这个分组能用哪些模型"的信息；
 * 但 `/api/pricing` 的每个模型都带 `enable_groups`，反过来聚合就能得到映射。
 *
 * 与模型广场共用 `['pricing']` 查询键，两处只发一次请求。
 */
export function useGroupModels(enabled = true) {
  const { data } = useQuery({
    queryKey: ['pricing'],
    queryFn: async () => requireServerSuccess(await getPricing()),
    staleTime: 5 * 60 * 1000,
    enabled,
  })

  return useMemo(() => {
    const map = new Map<string, string[]>()

    for (const model of data?.data ?? []) {
      const groups = model.enable_groups
      if (!groups?.length) continue
      for (const group of groups) {
        const list = map.get(group)
        if (list) {
          list.push(model.model_name)
        } else {
          map.set(group, [model.model_name])
        }
      }
    }

    for (const list of map.values()) list.sort()

    return map
  }, [data])
}
