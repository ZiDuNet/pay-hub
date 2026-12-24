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
import { describe, expect, it } from 'vitest'

import { getYesterdayRange } from '../time'

describe('getYesterdayRange', () => {
  it('返回昨天 00:00:00 到今日 00:00:00 之前一毫秒', () => {
    // 2026-12-25 15:30 本地时间
    const now = new Date(2026, 11, 25, 15, 30, 0)
    const { start, end } = getYesterdayRange(now)

    expect(start.getFullYear()).toBe(2026)
    expect(start.getMonth()).toBe(11)
    expect(start.getDate()).toBe(24)
    expect(start.getHours()).toBe(0)
    expect(start.getMinutes()).toBe(0)
    expect(start.getSeconds()).toBe(0)

    // 结束为昨天 23:59:59.999（今天 00:00 的前一毫秒）
    expect(end.getDate()).toBe(24)
    expect(end.getHours()).toBe(23)
    expect(end.getMinutes()).toBe(59)
    expect(end.getSeconds()).toBe(59)

    // 跨度正好 24 小时
    expect(end.getTime() - start.getTime()).toBe(24 * 60 * 60 * 1000 - 1)
  })

  it('跨月边界正确回退一天', () => {
    // 2026-01-01 09:00 → 昨天应为 2025-12-31
    const now = new Date(2026, 0, 1, 9, 0, 0)
    const { start, end } = getYesterdayRange(now)
    expect(start.getFullYear()).toBe(2025)
    expect(start.getMonth()).toBe(11)
    expect(start.getDate()).toBe(31)
    expect(end.getDate()).toBe(31)
  })
})
