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
import { render, screen } from '@testing-library/react'
import i18next from 'i18next'
import { beforeAll, describe, expect, test } from 'vitest'

import { TimingMetricsCell } from '../timing-metrics-cell'

beforeAll(() => {
  i18next.addResourceBundle('en', 'translation', {
    'First token': 'First token',
    Duration: 'Duration',
    'Output TPS': 'Output TPS',
    'N/A': 'N/A',
    Effort: 'Effort',
  })
})

describe('TimingMetricsCell', () => {
  test('同时展示首字、总耗时、输出 TPS 三项，时间保留两位小数', () => {
    render(
      <TimingMetricsCell
        useTimeSec={16.76}
        completionTokens={42}
        frtMs={4980}
        isStream
        tokensPerSecond={42 / 16.76}
      />
    )

    expect(screen.getByText('First token')).toBeVisible()
    expect(screen.getByText('4.98s')).toBeVisible()
    expect(screen.getByText('Duration')).toBeVisible()
    expect(screen.getByText('16.76s')).toBeVisible()
    expect(screen.getByText('Output TPS')).toBeVisible()
    expect(screen.getByText('2.5 tok/s')).toBeVisible()
  })

  test('非流式请求不显示首字行，但仍展示耗时与输出 TPS', () => {
    render(
      <TimingMetricsCell
        useTimeSec={3.2}
        completionTokens={80}
        isStream={false}
        tokensPerSecond={25}
      />
    )

    expect(screen.queryByText('First token')).toBeNull()
    expect(screen.getByText('3.20s')).toBeVisible()
    expect(screen.getByText('25.0 tok/s')).toBeVisible()
  })

  test('缺少吞吐数据时不渲染输出 TPS 行，避免无意义的占位符', () => {
    render(
      <TimingMetricsCell
        useTimeSec={1.5}
        completionTokens={0}
        isStream={false}
        tokensPerSecond={null}
      />
    )

    expect(screen.queryByText('Output TPS')).toBeNull()
    expect(screen.queryByText('—')).toBeNull()
    // 耗时仍要展示，不能整块空掉。
    expect(screen.getByText('1.50s')).toBeVisible()
  })

  test('超过一分钟的耗时按 分+秒 展示，仍保留两位小数', () => {
    render(
      <TimingMetricsCell
        useTimeSec={95.5}
        completionTokens={500}
        isStream={false}
        tokensPerSecond={6}
      />
    )

    expect(screen.getByText('1m 35.50s')).toBeVisible()
  })

  test('有推理强度时追加 Effort 行，取值保持英文原文不翻译', () => {
    render(
      <TimingMetricsCell
        useTimeSec={4}
        completionTokens={120}
        isStream={false}
        tokensPerSecond={30}
        reasoningEffort='xhigh'
      />
    )

    expect(screen.getByText('Effort')).toBeVisible()
    expect(screen.getByText('Extra high')).toBeVisible()
  })

  test('没有推理强度时不渲染 Effort 行', () => {
    render(
      <TimingMetricsCell
        useTimeSec={4}
        completionTokens={120}
        isStream={false}
        tokensPerSecond={30}
      />
    )

    expect(screen.queryByText('Effort')).toBeNull()
  })

  test('未知推理强度取值原样展示，不吞掉信息', () => {
    render(
      <TimingMetricsCell
        useTimeSec={4}
        completionTokens={120}
        isStream={false}
        tokensPerSecond={30}
        reasoningEffort='custom-tier'
      />
    )

    expect(screen.getByText('custom-tier')).toBeVisible()
  })
})
