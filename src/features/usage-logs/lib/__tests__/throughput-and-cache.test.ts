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
import { describe, expect, test } from 'vitest'

import { computeCacheHitRate, computeTokensPerSecond } from '../format'

describe('computeTokensPerSecond', () => {
  test('扣掉首字等待后按纯生成耗时计算速度', () => {
    // 后端整秒耗时 10 秒，首字等了 8 秒，实际生成 2 秒。
    expect(
      computeTokensPerSecond({
        useTimeSec: 10,
        completionTokens: 500,
        frtMs: 8000,
      })
    ).toBe(250)
  })

  test('没有首字时间时退回整段耗时', () => {
    expect(
      computeTokensPerSecond({ useTimeSec: 5, completionTokens: 100 })
    ).toBe(20)
  })

  test('首字时间为 0 或负数时视为无首字数据', () => {
    expect(
      computeTokensPerSecond({
        useTimeSec: 4,
        completionTokens: 80,
        frtMs: 0,
      })
    ).toBe(20)
    expect(
      computeTokensPerSecond({
        useTimeSec: 4,
        completionTokens: 80,
        frtMs: -500,
      })
    ).toBe(20)
  })

  test('首字等待超过整段耗时（整秒取整导致）时退回整段耗时而不是产生负分母', () => {
    expect(
      computeTokensPerSecond({
        useTimeSec: 1,
        completionTokens: 60,
        frtMs: 1500,
      })
    ).toBe(60)
  })

  test('首字接近整段耗时时不放大 TPS（回归 79705 tok/s 的爆炸）', () => {
    // use_time 整秒 60，首字 59.4 秒：裸减只剩 0.6 秒，会算出几十万。
    // 修正后应退回整段耗时，得到合理的 79705/60 级别以下的值。
    const tps = computeTokensPerSecond({
      useTimeSec: 60,
      completionTokens: 800,
      frtMs: 59400,
    })
    expect(tps).toBeCloseTo(800 / 60, 5)
    expect(tps).toBeLessThan(100)
  })

  test('扣完首字不足 1 秒（落在整秒误差内）时退回整段耗时', () => {
    expect(
      computeTokensPerSecond({
        useTimeSec: 5,
        completionTokens: 250,
        frtMs: 4500,
      })
    ).toBe(50)
  })

  test('耗时或输出 token 非正时不给速度', () => {
    expect(
      computeTokensPerSecond({ useTimeSec: 0, completionTokens: 100 })
    ).toBeNull()
    expect(
      computeTokensPerSecond({ useTimeSec: 3, completionTokens: 0 })
    ).toBeNull()
  })
})

describe('computeCacheHitRate', () => {
  test('命中 token 占 prompt 的比例', () => {
    expect(
      computeCacheHitRate({ promptTokens: 6094, cacheTokens: 5363 })
    ).toBeCloseTo(0.88, 2)
  })

  test('全部命中时是 100%', () => {
    expect(computeCacheHitRate({ promptTokens: 1000, cacheTokens: 1000 })).toBe(
      1
    )
  })

  test('没有缓存用量时不显示命中率', () => {
    expect(
      computeCacheHitRate({ promptTokens: 1000, cacheTokens: 0 })
    ).toBeNull()
  })

  test('prompt token 缺失时不显示命中率', () => {
    expect(
      computeCacheHitRate({ promptTokens: 0, cacheTokens: 100 })
    ).toBeNull()
  })

  test('缓存 token 超过 prompt 总量时夹到 100%', () => {
    expect(computeCacheHitRate({ promptTokens: 100, cacheTokens: 250 })).toBe(1)
  })
})
