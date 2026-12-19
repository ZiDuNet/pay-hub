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
import { useQuery } from '@tanstack/react-query'
import { VChart } from '@visactor/react-vchart'
import { Users, Loader2 } from 'lucide-react'
import { useEffect, useMemo, useState, useRef, useCallback } from 'react'
import { useTranslation } from 'react-i18next'

import { IconBadge } from '@/components/ui/icon-badge'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useTheme } from '@/context/theme-provider'
import {
  getFlowQuotaDates,
  getUserQuotaDataByUsers,
} from '@/features/dashboard/api'
import {
  TIME_GRANULARITY_OPTIONS,
  TIME_RANGE_PRESETS,
} from '@/features/dashboard/constants'
import {
  buildUserUsageDetails,
  buildUserUsageRows,
  getDefaultDays,
  saveGranularity,
  processUserChartData,
  sumTotals,
  summarizeDistribution,
  todayRange,
  type DistributionSlice,
  type UsageTotals,
  type UserUsageRow,
} from '@/features/dashboard/lib'
import type {
  FlowQuotaDataItem,
  ProcessedUserChartData,
  UserChartsFilters,
} from '@/features/dashboard/types'
import { requireServerSuccess } from '@/lib/server-error-message'
import { getRollingDateRange, type TimeGranularity } from '@/lib/time'
import { VCHART_OPTION } from '@/lib/vchart'

import { UserDistribution, type DistributionMetric } from './user-distribution'
import { UserUsageStats } from './user-usage-stats'
import { UserUsageTable } from './user-usage-table'

// 累计口径起点固定在 2020-01-01，避免把「全部历史」算成超长区间导致精度问题。
const CUMULATIVE_START_TIMESTAMP = Math.floor(
  new Date('2020-01-01T00:00:00').getTime() / 1000
)

let themeManagerPromise: Promise<
  (typeof import('@visactor/vchart'))['ThemeManager']
> | null = null

const USER_CHARTS: {
  value: string
  labelKey: string
  specKey: keyof ProcessedUserChartData
}[] = [
  {
    value: 'rank',
    labelKey: 'User Consumption Ranking',
    specKey: 'spec_user_rank',
  },
  {
    value: 'trend',
    labelKey: 'User Consumption Trend',
    specKey: 'spec_user_trend',
  },
]

const TOP_USER_LIMIT_OPTIONS = [5, 10, 20, 50]

interface UserChartsProps {
  filters: UserChartsFilters
  onFiltersChange: (filters: UserChartsFilters) => void
}

export function UserCharts(props: UserChartsProps) {
  const { t } = useTranslation()
  const { resolvedTheme } = useTheme()
  const [themeReady, setThemeReady] = useState(false)
  const themeManagerRef = useRef<
    (typeof import('@visactor/vchart'))['ThemeManager'] | null
  >(null)

  // The selection is owned by the dashboard parent so it persists across
  // sub-section switches; the rolling window is derived from the chosen range.
  const timeGranularity = props.filters.timeGranularity
  const selectedRange = props.filters.selectedRange
  const topUserLimit = props.filters.topUserLimit
  const onFiltersChange = props.onFiltersChange

  const timeRange = useMemo(() => {
    const { start, end } = getRollingDateRange(selectedRange)
    return {
      start_timestamp: Math.floor(start.getTime() / 1000),
      end_timestamp: Math.floor(end.getTime() / 1000),
    }
  }, [selectedRange])

  const handleRangeChange = useCallback(
    (days: number) => {
      onFiltersChange({ ...props.filters, selectedRange: days })
    },
    [onFiltersChange, props.filters]
  )

  const handleGranularityChange = useCallback(
    (g: TimeGranularity) => {
      saveGranularity(g)
      onFiltersChange({
        ...props.filters,
        timeGranularity: g,
        selectedRange: getDefaultDays(g),
      })
    },
    [onFiltersChange, props.filters]
  )

  const handleTopUserLimitChange = useCallback(
    (limit: number) => {
      onFiltersChange({ ...props.filters, topUserLimit: limit })
    },
    [onFiltersChange, props.filters]
  )

  useEffect(() => {
    const updateTheme = async () => {
      setThemeReady(false)
      if (!themeManagerPromise) {
        themeManagerPromise = import('@visactor/vchart').then(
          (m) => m.ThemeManager
        )
      }
      const ThemeManager = await themeManagerPromise
      themeManagerRef.current = ThemeManager
      ThemeManager.setCurrentTheme(resolvedTheme === 'dark' ? 'dark' : 'light')
      setThemeReady(true)
    }
    updateTheme()
  }, [resolvedTheme])

  const { data: userData, isLoading } = useQuery({
    queryKey: ['dashboard', 'user-quota', timeRange],
    queryFn: async () =>
      requireServerSuccess(await getUserQuotaDataByUsers(timeRange)),
    select: (res) => (res.success ? res.data : []),
    staleTime: 60_000,
  })

  // 今日区间（自然日 00:00 起）与累计区间，用于「今日 vs 累计」用户用量对照。
  // 用惰性初始化固定一次时间窗口，避免每次渲染都重新取当前时间。
  const [today] = useState(() => todayRange())
  const cumulativeRange = useMemo(
    () => ({
      start_timestamp: CUMULATIVE_START_TIMESTAMP,
      end_timestamp: today.end,
    }),
    [today]
  )

  const { data: flowData, isLoading: flowLoading } = useQuery({
    queryKey: ['dashboard', 'user-usage-flow', cumulativeRange, today],
    queryFn: async () => {
      const [cumulativeRes, todayRes] = await Promise.all([
        getFlowQuotaDates(cumulativeRange, true),
        getFlowQuotaDates(
          { start_timestamp: today.start, end_timestamp: today.end },
          true
        ),
      ])
      return {
        cumulative: (cumulativeRes.success
          ? cumulativeRes.data
          : []) as FlowQuotaDataItem[],
        today: (todayRes.success ? todayRes.data : []) as FlowQuotaDataItem[],
      }
    },
    staleTime: 60_000,
  })

  const [distMetric, setDistMetric] = useState<DistributionMetric>('tokens')

  const usageRows = useMemo<UserUsageRow[]>(
    () =>
      buildUserUsageRows(flowData?.cumulative ?? [], flowData?.today ?? [], 2),
    [flowData]
  )

  const usageDetails = useMemo(
    () =>
      buildUserUsageDetails(flowData?.cumulative ?? [], flowData?.today ?? []),
    [flowData]
  )

  const todayTotals = useMemo<UsageTotals>(
    () => sumTotals(flowData?.today ?? []),
    [flowData]
  )
  const cumulativeTotals = useMemo<UsageTotals>(
    () => sumTotals(flowData?.cumulative ?? []),
    [flowData]
  )

  const modelSlices = useMemo<DistributionSlice[]>(
    () => summarizeDistribution(flowData?.today ?? [], 'model'),
    [flowData]
  )
  const groupSlices = useMemo<DistributionSlice[]>(
    () => summarizeDistribution(flowData?.today ?? [], 'group'),
    [flowData]
  )

  const chartData = useMemo(
    () =>
      processUserChartData(
        isLoading ? [] : (userData ?? []),
        timeGranularity,
        t,
        topUserLimit
      ),
    [userData, isLoading, timeGranularity, t, topUserLimit]
  )

  return (
    <div className='space-y-3'>
      <div className='flex items-center gap-1.5 overflow-x-auto pb-1 sm:gap-2'>
        <Tabs
          value={String(selectedRange)}
          onValueChange={(value) => handleRangeChange(Number(value))}
          className='shrink-0'
        >
          <TabsList>
            {TIME_RANGE_PRESETS.map((preset) => (
              <TabsTrigger
                key={preset.days}
                value={String(preset.days)}
                className='px-2.5 text-xs'
              >
                {t(preset.label)}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>

        <Tabs
          value={timeGranularity}
          onValueChange={(value) =>
            handleGranularityChange(value as TimeGranularity)
          }
          className='shrink-0'
        >
          <TabsList>
            {TIME_GRANULARITY_OPTIONS.map((opt) => (
              <TabsTrigger
                key={opt.value}
                value={opt.value}
                className='px-2.5 text-xs'
              >
                {t(opt.label)}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>

        <Tabs
          value={String(topUserLimit)}
          onValueChange={(value) => handleTopUserLimitChange(Number(value))}
          className='shrink-0'
        >
          <TabsList>
            <span className='text-muted-foreground px-2 text-xs font-medium whitespace-nowrap'>
              {t('Top Users')}
            </span>
            {TOP_USER_LIMIT_OPTIONS.map((limit) => (
              <TabsTrigger
                key={limit}
                value={String(limit)}
                className='px-2.5 text-xs'
              >
                {t('Top {{count}}', { count: limit })}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>

        {(isLoading || flowLoading) && (
          <Loader2 className='text-muted-foreground size-4 animate-spin' />
        )}
      </div>

      {/* 今日 vs 累计的用户用量总览：KPI 卡 + 每用户总表 + 分布环形图。 */}
      <UserUsageStats
        today={todayTotals}
        cumulative={cumulativeTotals}
        loading={flowLoading}
      />
      <UserUsageTable
        rows={usageRows}
        details={usageDetails}
        loading={flowLoading}
      />
      <UserDistribution
        modelSlices={modelSlices}
        groupSlices={groupSlices}
        metric={distMetric}
        onMetricChange={setDistMetric}
        loading={flowLoading}
      />

      <div className='grid gap-3'>
        {USER_CHARTS.map((chart) => {
          const spec = chartData[chart.specKey]

          return (
            <div
              key={chart.value}
              className='overflow-hidden rounded-lg border'
            >
              <div className='flex w-full items-center gap-2 border-b px-3 py-2 sm:px-5 sm:py-3'>
                <IconBadge tone='info' size='sm'>
                  <Users />
                </IconBadge>
                <div className='text-sm font-semibold'>{t(chart.labelKey)}</div>
              </div>

              <div className='h-[300px] p-1.5 sm:h-96 sm:p-2'>
                {isLoading ? (
                  <Skeleton className='h-full w-full' />
                ) : (
                  themeReady &&
                  spec && (
                    <VChart
                      key={`user-${chart.value}-${topUserLimit}-${resolvedTheme}`}
                      spec={{
                        ...spec,
                        theme: resolvedTheme === 'dark' ? 'dark' : 'light',
                        background: 'transparent',
                      }}
                      option={VCHART_OPTION}
                    />
                  )
                )}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
