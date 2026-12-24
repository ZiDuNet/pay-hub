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
import { TIME_GRANULARITY_OPTIONS } from '@/features/dashboard/constants'
import {
  buildUserUsageDetails,
  buildUserUsageRows,
  getDefaultDays,
  saveGranularity,
  processUserChartData,
  sumTotals,
  summarizeDistribution,
  type DistributionSlice,
  type UsageTotals,
  type UserUsageRow,
} from '@/features/dashboard/lib'
import type {
  FlowQuotaDataItem,
  ProcessedUserChartData,
  UserChartsFilters,
  UserChartsRange,
} from '@/features/dashboard/types'
import { requireServerSuccess } from '@/lib/server-error-message'
import {
  getRollingDateRange,
  getTodayRange,
  getYesterdayRange,
  type TimeGranularity,
} from '@/lib/time'
import { VCHART_OPTION } from '@/lib/vchart'

import { UserDistribution, type DistributionMetric } from './user-distribution'
import { UserUsageStats } from './user-usage-stats'
import { UserUsageTable } from './user-usage-table'

// 累计口径起点固定在 2020-01-01，避免把「全部历史」算成超长区间导致精度问题。
const CUMULATIVE_START_TIMESTAMP = Math.floor(
  new Date('2020-01-01T00:00:00').getTime() / 1000
)

// 用户统计页的时间区间页签：今天 / 昨天 / 近24h / 7天 / 14天 / 近1月。
const USER_RANGE_TABS: { value: string; labelKey: string }[] = [
  { value: 'today', labelKey: 'Today' },
  { value: 'yesterday', labelKey: 'Yesterday' },
  { value: 'near24h', labelKey: 'Near 24 Hours' },
  { value: '7', labelKey: '7 Days' },
  { value: '14', labelKey: '14 Days' },
  { value: '29', labelKey: 'Near 30 Days' },
]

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
    let start: Date
    let end: Date
    if (selectedRange === 'today') {
      ;({ start, end } = getTodayRange())
    } else if (selectedRange === 'yesterday') {
      ;({ start, end } = getYesterdayRange())
    } else if (selectedRange === 'near24h') {
      ;({ start, end } = getRollingDateRange(1))
    } else {
      ;({ start, end } = getRollingDateRange(selectedRange))
    }
    return {
      start_timestamp: Math.floor(start.getTime() / 1000),
      end_timestamp: Math.floor(end.getTime() / 1000),
    }
  }, [selectedRange])

  const handleRangeChange = useCallback(
    (range: UserChartsRange) => {
      onFiltersChange({ ...props.filters, selectedRange: range })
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

  // 用户用量总览与上方时间筛选联动：
  //   period  = 当前筛选区间（所选天数 / 昨天）
  //   allTime = 2020-01-01 至今全部历史，作为对照
  const periodRange = timeRange
  const allTimeRange = useMemo(
    () => ({
      start_timestamp: CUMULATIVE_START_TIMESTAMP,
      end_timestamp: periodRange.end_timestamp,
    }),
    [periodRange.end_timestamp]
  )

  const { data: flowData, isLoading: flowLoading } = useQuery({
    queryKey: ['dashboard', 'user-usage-flow', periodRange, allTimeRange],
    queryFn: async () => {
      const [allTimeRes, periodRes] = await Promise.all([
        getFlowQuotaDates(allTimeRange, true),
        getFlowQuotaDates(periodRange, true),
      ])
      return {
        cumulative: (allTimeRes.success
          ? allTimeRes.data
          : []) as FlowQuotaDataItem[],
        today: (periodRes.success ? periodRes.data : []) as FlowQuotaDataItem[],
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
          onValueChange={(value) =>
            handleRangeChange(
              USER_RANGE_TABS.some((tab) => tab.value === value)
                ? (value as UserChartsRange)
                : Number(value)
            )
          }
          className='shrink-0'
        >
          <TabsList>
            {USER_RANGE_TABS.map((tab) => (
              <TabsTrigger
                key={tab.value}
                value={tab.value}
                className='px-2.5 text-xs'
              >
                {t(tab.labelKey)}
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
