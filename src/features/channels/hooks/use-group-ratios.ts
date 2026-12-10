import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'

import { useStatus } from '@/hooks/use-status'
import { getUserGroups } from '@/lib/api'
import { requireServerSuccess } from '@/lib/server-error-message'

/**
 * 分组倍率查询。
 *
 * 数据来源：
 * - `/api/user/self/groups` → 每个分组 `{ ratio, desc }`
 * - `/api/status` → `usd_exchange_rate`
 *
 * 人民币倍率 = 分组倍率 × 汇率。
 *
 * **只在渠道编辑弹窗与渠道列表展示，其他任何页面都不使用。**
 */
export type GroupRatioInfo = {
  /** 美元倍率；`auto` 分组没有确定值，为 null */
  usd: number | null
  /** 人民币倍率 = usd × 汇率 */
  cny: number | null
}

export function useGroupRatios(enabled = true) {
  const { status } = useStatus()
  // `/api/status` 原样透传，汇率字段是蛇形命名
  const rawRate = status?.usd_exchange_rate
  const exchangeRate = typeof rawRate === 'number' ? rawRate : 0

  const query = useQuery({
    queryKey: ['group-ratios'],
    queryFn: async () => requireServerSuccess(await getUserGroups()),
    enabled,
    staleTime: 60_000,
  })

  const ratios = useMemo(() => {
    const map = new Map<string, GroupRatioInfo>()
    const data = query.data?.data

    if (!data) return map

    for (const [group, info] of Object.entries(data)) {
      // `auto` 分组的 ratio 是字符串 "auto"，没有可换算的数值
      const usd = typeof info.ratio === 'number' ? info.ratio : null

      map.set(group, {
        usd,
        cny: usd === null || exchangeRate <= 0 ? null : usd * exchangeRate,
      })
    }

    return map
  }, [query.data, exchangeRate])

  return { ratios, exchangeRate, isLoading: query.isPending }
}

/** 渠道列表与编辑弹窗共用的倍率文案：`$0.03x | ¥0.21x` */
export function formatRatioHint(info: GroupRatioInfo | undefined): string {
  if (!info || info.usd === null) return ''

  const usd = `$${info.usd.toFixed(2)}x`
  if (info.cny === null) return usd

  return `${usd} | ¥${info.cny.toFixed(2)}x`
}
