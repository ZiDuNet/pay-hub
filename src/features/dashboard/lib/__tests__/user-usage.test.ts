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

import type { FlowQuotaDataItem } from '../../types'
import {
  buildUserUsageDetails,
  buildUserUsageRows,
  metricValue,
  summarizeByUser,
  summarizeDistribution,
  sumTotals,
  todayRange,
} from '../user-usage'

function row(overrides: Partial<FlowQuotaDataItem>): FlowQuotaDataItem {
  return {
    user_id: 1,
    username: 'alice',
    model_name: 'gpt',
    use_group: 'default',
    token_used: 0,
    count: 0,
    quota: 0,
    ...overrides,
  }
}

describe('summarizeByUser', () => {
  test('按用户汇总 token/请求/消费，并把同一用户的多个模型合并', () => {
    const map = summarizeByUser([
      row({
        username: 'alice',
        model_name: 'gpt',
        token_used: 100,
        count: 2,
        quota: 10,
      }),
      row({
        username: 'alice',
        model_name: 'claude',
        token_used: 300,
        count: 1,
        quota: 30,
      }),
      row({
        user_id: 2,
        username: 'bob',
        model_name: 'gpt',
        token_used: 50,
        count: 1,
        quota: 5,
      }),
    ])

    const alice = map.get('id:1')
    expect(alice?.tokenUsed).toBe(400)
    expect(alice?.count).toBe(3)
    expect(alice?.quota).toBe(40)
    // 主力模型按 token 倒序，claude 在前。
    expect(alice?.topModels[0].modelName).toBe('claude')
    expect(alice?.topModels[0].tokenUsed).toBe(300)
  })

  test('主力模型数量受 topModelLimit 限制', () => {
    const map = summarizeByUser(
      [
        row({ model_name: 'm1', token_used: 10 }),
        row({ model_name: 'm2', token_used: 20 }),
        row({ model_name: 'm3', token_used: 30 }),
      ],
      2
    )
    expect(map.get('id:1')?.topModels).toHaveLength(2)
    expect(map.get('id:1')?.topModels.map((m) => m.modelName)).toEqual([
      'm3',
      'm2',
    ])
  })

  test('缺少 user_id 时退化为按用户名归并', () => {
    const map = summarizeByUser([
      row({ user_id: 0, username: 'ghost', token_used: 5 }),
      row({ user_id: 0, username: 'ghost', token_used: 7 }),
    ])
    expect(map.get('name:ghost')?.tokenUsed).toBe(12)
  })
})

describe('buildUserUsageRows', () => {
  test('今日与累计并列，各自独立汇总', () => {
    const cumulative = [
      row({ username: 'alice', token_used: 1000, count: 10, quota: 100 }),
    ]
    const today = [
      row({ username: 'alice', token_used: 200, count: 2, quota: 20 }),
    ]
    const rows = buildUserUsageRows(cumulative, today)
    expect(rows).toHaveLength(1)
    expect(rows[0].tokenUsed).toBe(1000)
    expect(rows[0].today?.tokenUsed).toBe(200)
  })

  test('今日有量但累计区间未覆盖的用户也会出现，累计部分为空', () => {
    const rows = buildUserUsageRows(
      [],
      [row({ username: 'newbie', token_used: 30, count: 1, quota: 3 })]
    )
    expect(rows).toHaveLength(1)
    expect(rows[0].username).toBe('newbie')
    expect(rows[0].today?.tokenUsed).toBe(30)
  })

  test('按累计 token 倒序排列', () => {
    const rows = buildUserUsageRows(
      [
        row({ user_id: 1, username: 'small', token_used: 10 }),
        row({ user_id: 2, username: 'big', token_used: 999 }),
      ],
      []
    )
    expect(rows.map((r) => r.username)).toEqual(['big', 'small'])
  })
})

describe('summarizeDistribution', () => {
  test('按模型维度汇总并倒序', () => {
    const slices = summarizeDistribution(
      [
        row({ model_name: 'gpt', token_used: 100, count: 1, quota: 10 }),
        row({ model_name: 'gpt', token_used: 100, count: 1, quota: 10 }),
        row({ model_name: 'claude', token_used: 50, count: 1, quota: 5 }),
      ],
      'model'
    )
    expect(slices[0]).toMatchObject({
      name: 'gpt',
      tokenUsed: 200,
      count: 2,
      quota: 20,
    })
  })

  test('按分组维度汇总', () => {
    const slices = summarizeDistribution(
      [
        row({ use_group: 'vip', token_used: 10 }),
        row({ use_group: 'vip', token_used: 20 }),
        row({ use_group: 'default', token_used: 5 }),
      ],
      'group'
    )
    expect(slices[0]).toMatchObject({ name: 'vip', tokenUsed: 30 })
  })
})

describe('sumTotals', () => {
  test('统计总量与去重后的活跃用户数', () => {
    const totals = sumTotals([
      row({ user_id: 1, token_used: 100, count: 2, quota: 10 }),
      row({ user_id: 1, token_used: 50, count: 1, quota: 5 }),
      row({ user_id: 2, token_used: 30, count: 1, quota: 3 }),
    ])
    expect(totals).toEqual({
      tokenUsed: 180,
      count: 4,
      quota: 18,
      activeUsers: 2,
    })
  })

  test('空数据返回全零', () => {
    expect(sumTotals([])).toEqual({
      tokenUsed: 0,
      count: 0,
      quota: 0,
      activeUsers: 0,
    })
  })
})

describe('metricValue', () => {
  test('按指标取对应数值', () => {
    const slice = { name: 'x', tokenUsed: 100, count: 5, quota: 7 }
    expect(metricValue(slice, 'tokens')).toBe(100)
    expect(metricValue(slice, 'requests')).toBe(5)
    expect(metricValue(slice, 'quota')).toBe(7)
  })
})

describe('todayRange', () => {
  test('起点是当天 00:00:00，终点是传入时刻', () => {
    const now = new Date(2026, 11, 19, 15, 30, 0)
    const { start, end } = todayRange(now)
    const startDate = new Date(start * 1000)
    expect(startDate.getHours()).toBe(0)
    expect(startDate.getMinutes()).toBe(0)
    expect(startDate.getDate()).toBe(19)
    expect(end).toBe(Math.floor(now.getTime() / 1000))
  })
})

describe('buildUserUsageDetails', () => {
  test('按模型/分组/渠道拆解今日与累计，各维度独立汇总', () => {
    const cumulative = [
      row({
        username: 'alice',
        model_name: 'gpt',
        use_group: 'vip',
        channel_name: 'ch-a',
        token_used: 100,
        count: 2,
        quota: 10,
      }),
      row({
        username: 'alice',
        model_name: 'claude',
        use_group: 'vip',
        channel_name: 'ch-b',
        token_used: 300,
        count: 1,
        quota: 30,
      }),
    ]
    const today = [
      row({
        username: 'alice',
        model_name: 'gpt',
        use_group: 'vip',
        channel_name: 'ch-a',
        token_used: 40,
        count: 1,
        quota: 4,
      }),
    ]
    const details = buildUserUsageDetails(cumulative, today)
    const alice = details.get('id:1')
    expect(alice).toBeTruthy()
    // 累计：模型 2 个、分组 1 个、渠道 2 个
    expect(alice?.cumulative.models).toHaveLength(2)
    expect(alice?.cumulative.models[0].name).toBe('claude')
    expect(alice?.cumulative.groups).toHaveLength(1)
    expect(alice?.cumulative.groups[0]).toMatchObject({
      name: 'vip',
      tokenUsed: 400,
      count: 3,
      quota: 40,
    })
    expect(alice?.cumulative.channels).toHaveLength(2)
    // 今日：只有 gpt / ch-a
    expect(alice?.today.models).toHaveLength(1)
    expect(alice?.today.models[0]).toMatchObject({ name: 'gpt', tokenUsed: 40 })
    expect(alice?.today.channels[0].name).toBe('ch-a')
  })

  test('某用户只在今日出现时，累计明细为空数组', () => {
    const details = buildUserUsageDetails(
      [],
      [row({ username: 'newbie', model_name: 'gpt', token_used: 5 })]
    )
    const newbie = details.get('id:1')
    expect(newbie?.today.models).toHaveLength(1)
    expect(newbie?.cumulative.models).toHaveLength(0)
    expect(newbie?.cumulative.groups).toHaveLength(0)
  })
})
