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
import { VChart } from '@visactor/react-vchart'
import { PieChart } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { IconBadge } from '@/components/ui/icon-badge'
import { Skeleton } from '@/components/ui/skeleton'
import { useTheme } from '@/context/theme-provider'
import { toIntlLocale } from '@/i18n/languages'
import { formatQuotaWithCurrency } from '@/lib/currency'
import { formatCompactNumber, formatNumber } from '@/lib/format'
import { VCHART_OPTION } from '@/lib/vchart'

import { metricValue, type DistributionSlice } from '../../lib'

export type DistributionDimension = 'model' | 'group'
export type DistributionMetric = 'tokens' | 'quota' | 'requests'

const METRIC_OPTIONS: { value: DistributionMetric; labelKey: string }[] = [
  { value: 'tokens', labelKey: 'By Token' },
  { value: 'quota', labelKey: 'By Cost' },
  { value: 'requests', labelKey: 'By Requests' },
]

const DONUT_COLORS = [
  '#4A7BFF',
  '#25C29A',
  '#F4B740',
  '#F26B5B',
  '#9B7BFF',
  '#40BCF4',
  '#E86AB4',
  '#8BC34A',
  '#FF9F45',
  '#22B8CF',
]

let themeManagerPromise: Promise<
  (typeof import('@visactor/vchart'))['ThemeManager']
> | null = null

interface DistributionPanelProps {
  titleKey: string
  slices: DistributionSlice[]
  metric: DistributionMetric
  onMetricChange: (metric: DistributionMetric) => void
  loading?: boolean
}

function formatMetricValue(
  slice: DistributionSlice,
  metric: DistributionMetric,
  locale: Intl.LocalesArgument
): string {
  if (metric === 'quota') return formatQuotaWithCurrency(slice.quota)
  if (metric === 'requests') return formatNumber(slice.count, locale)
  return formatCompactNumber(slice.tokenUsed, locale)
}

/**
 * 单个「环形图 + 明细表」面板，对应 sub2api 的模型/分组分布卡片。
 * 支持按 Token / 成本 / 请求数切换口径，表格按当前口径倒序。
 */
export function DistributionPanel(props: DistributionPanelProps) {
  const { t, i18n } = useTranslation()
  const { resolvedTheme } = useTheme()
  const locale = toIntlLocale(i18n.resolvedLanguage || i18n.language)
  const [themeReady, setThemeReady] = useState(false)
  const themeManagerRef = useRef<
    (typeof import('@visactor/vchart'))['ThemeManager'] | null
  >(null)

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

  const totalValue = useMemo(
    () =>
      props.slices.reduce((sum, s) => sum + metricValue(s, props.metric), 0),
    [props.slices, props.metric]
  )

  // 环形图最多展示前 8 项，其余合并为「其他」，避免扇区过碎。
  const donutValues = useMemo(() => {
    const sorted = [...props.slices].sort(
      (a, b) => metricValue(b, props.metric) - metricValue(a, props.metric)
    )
    const head = sorted.slice(0, 8)
    const rest = sorted.slice(8)
    const values = head.map((s) => ({
      name: s.name,
      value: metricValue(s, props.metric),
    }))
    if (rest.length > 0) {
      values.push({
        name: t('Others'),
        value: rest.reduce((sum, s) => sum + metricValue(s, props.metric), 0),
      })
    }
    return values
  }, [props.slices, props.metric, t])

  const spec = useMemo(
    () => ({
      type: 'pie',
      data: [{ id: 'distribution', values: donutValues }],
      valueField: 'value',
      categoryField: 'name',
      outerRadius: 0.85,
      innerRadius: 0.6,
      label: { visible: false },
      legends: { visible: false },
      color: { type: 'ordinal', range: DONUT_COLORS },
      background: { fill: 'transparent' },
    }),
    [donutValues]
  )

  const sortedSlices = useMemo(
    () =>
      [...props.slices].sort(
        (a, b) => metricValue(b, props.metric) - metricValue(a, props.metric)
      ),
    [props.slices, props.metric]
  )

  const centerTotalLabel =
    props.metric === 'quota'
      ? formatQuotaWithCurrency(totalValue)
      : formatCompactNumber(totalValue, locale)

  let donutArea: React.ReactNode
  if (props.loading) {
    donutArea = <Skeleton className='h-full w-full rounded-full' />
  } else if (themeReady && donutValues.length > 0) {
    donutArea = (
      <>
        <VChart
          key={`donut-${props.titleKey}-${props.metric}-${resolvedTheme}-${donutValues.length}`}
          spec={{
            ...spec,
            theme: resolvedTheme === 'dark' ? 'dark' : 'light',
          }}
          option={VCHART_OPTION}
        />
        <div className='pointer-events-none absolute inset-0 flex flex-col items-center justify-center'>
          <span className='text-muted-foreground text-[10px]'>
            {t('Total')}
          </span>
          <span className='text-sm font-semibold tabular-nums'>
            {centerTotalLabel}
          </span>
        </div>
      </>
    )
  } else {
    donutArea = (
      <div className='text-muted-foreground flex h-full items-center justify-center text-xs'>
        {t('No data available')}
      </div>
    )
  }

  let listArea: React.ReactNode
  if (props.loading) {
    listArea = (
      <div className='space-y-2'>
        {['a', 'b', 'c', 'd'].map((key) => (
          <Skeleton key={key} className='h-6 w-full' />
        ))}
      </div>
    )
  } else if (sortedSlices.length === 0) {
    listArea = (
      <div className='text-muted-foreground py-6 text-center text-xs'>
        {t('No data available')}
      </div>
    )
  } else {
    listArea = (
      <div className='max-h-52 space-y-1 overflow-y-auto pr-1'>
        {sortedSlices.map((slice, index) => {
          const value = metricValue(slice, props.metric)
          const percent = totalValue > 0 ? (value / totalValue) * 100 : 0
          return (
            <div key={slice.name} className='flex items-center gap-2 text-xs'>
              <span
                aria-hidden='true'
                className='size-2 shrink-0 rounded-full'
                style={{
                  backgroundColor: DONUT_COLORS[index % DONUT_COLORS.length],
                }}
              />
              <span className='min-w-0 flex-1 truncate'>{slice.name}</span>
              <span className='text-muted-foreground w-14 shrink-0 text-right tabular-nums'>
                {formatMetricValue(slice, props.metric, locale)}
              </span>
              <span className='w-10 shrink-0 text-right font-medium tabular-nums'>
                {percent.toFixed(1)}%
              </span>
            </div>
          )
        })}
      </div>
    )
  }

  return (
    <div className='overflow-hidden rounded-lg border'>
      <div className='flex flex-wrap items-center justify-between gap-2 border-b px-3 py-2 sm:px-5 sm:py-3'>
        <div className='flex items-center gap-2'>
          <IconBadge tone='chart-1' size='sm'>
            <PieChart />
          </IconBadge>
          <div className='text-sm font-semibold'>{t(props.titleKey)}</div>
        </div>
        <div className='bg-muted/60 inline-flex h-7 overflow-x-auto rounded-lg border p-0.5'>
          {METRIC_OPTIONS.map((option) => (
            <button
              key={option.value}
              type='button'
              onClick={() => props.onMetricChange(option.value)}
              className={`shrink-0 rounded-md px-2.5 text-xs font-medium transition-colors ${
                props.metric === option.value
                  ? 'bg-background text-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {t(option.labelKey)}
            </button>
          ))}
        </div>
      </div>

      <div className='flex flex-col gap-3 p-3 sm:p-4 lg:flex-row lg:items-center'>
        <div className='relative mx-auto h-40 w-40 shrink-0'>{donutArea}</div>

        <div className='min-w-0 flex-1'>{listArea}</div>
      </div>
    </div>
  )
}

interface UserDistributionProps {
  modelSlices: DistributionSlice[]
  groupSlices: DistributionSlice[]
  metric: DistributionMetric
  onMetricChange: (metric: DistributionMetric) => void
  loading?: boolean
}

/** 模型分布 + 分组分布两栏组合。 */
export function UserDistribution(props: UserDistributionProps) {
  return (
    <div className='grid gap-3 xl:grid-cols-2'>
      <DistributionPanel
        titleKey='Model Distribution'
        slices={props.modelSlices}
        metric={props.metric}
        onMetricChange={props.onMetricChange}
        loading={props.loading}
      />
      <DistributionPanel
        titleKey='Group Distribution'
        slices={props.groupSlices}
        metric={props.metric}
        onMetricChange={props.onMetricChange}
        loading={props.loading}
      />
    </div>
  )
}
