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
import type { FlowQuotaDataItem, FlowMetric } from '../types'

/** 单个用户在某段时间内的用量汇总。 */
export interface UserUsageSummary {
  key: string
  userId?: number
  username: string
  tokenUsed: number
  count: number
  quota: number
  /** 按该用户在区间内的用量挑选出的主力模型（按 token 排序）。 */
  topModels: { modelName: string; tokenUsed: number; quota: number }[]
}

/** 一行「今日 / 累计」并列的用户用量。 */
export interface UserUsageRow extends UserUsageSummary {
  today: UserUsageSummary | null
}

function userKey(item: FlowQuotaDataItem): string {
  if (item.user_id && item.user_id > 0) return `id:${item.user_id}`
  return `name:${item.username || 'unknown'}`
}

/**
 * 把 flow 接口的聚合行按用户汇总，并按 token 用量挑选主力模型。
 *
 * `flow` 返回的是「用户 × 分组 × 模型 × 渠道」粒度，一个用户会散成多行，
 * 这里统一收敛到用户维度；模型明细按 token_used 倒序保留前 `topModelLimit` 个。
 */
export function summarizeByUser(
  rows: FlowQuotaDataItem[],
  topModelLimit = 2
): Map<string, UserUsageSummary> {
  const summaryMap = new Map<string, UserUsageSummary>()
  const modelMap = new Map<
    string,
    Map<string, { tokenUsed: number; quota: number }>
  >()

  for (const row of rows) {
    const key = userKey(row)
    const tokenUsed = Number(row.token_used) || 0
    const count = Number(row.count) || 0
    const quota = Number(row.quota) || 0

    let summary = summaryMap.get(key)
    if (!summary) {
      summary = {
        key,
        userId: row.user_id,
        username: row.username || 'unknown',
        tokenUsed: 0,
        count: 0,
        quota: 0,
        topModels: [],
      }
      summaryMap.set(key, summary)
      modelMap.set(key, new Map())
    }
    summary.tokenUsed += tokenUsed
    summary.count += count
    summary.quota += quota

    const modelName = row.model_name || 'unknown'
    const perUser = modelMap.get(key) ?? new Map()
    if (!modelMap.has(key)) modelMap.set(key, perUser)
    const prev = perUser.get(modelName) || { tokenUsed: 0, quota: 0 }
    perUser.set(modelName, {
      tokenUsed: prev.tokenUsed + tokenUsed,
      quota: prev.quota + quota,
    })
  }

  for (const [key, summary] of summaryMap) {
    const perUser = modelMap.get(key) ?? new Map()
    summary.topModels = [...perUser.entries()]
      .map(([modelName, value]) => ({ modelName, ...value }))
      .sort((a, b) => b.tokenUsed - a.tokenUsed)
      .slice(0, topModelLimit)
  }

  return summaryMap
}

/**
 * 合并「累计」区间与「今日」区间两份汇总，得到每个用户一行、今日与累计并列的数据。
 * 只保留在任一区间出现过的用户，按累计 token 倒序。
 */
export function buildUserUsageRows(
  cumulativeRows: FlowQuotaDataItem[],
  todayRows: FlowQuotaDataItem[],
  topModelLimit = 2
): UserUsageRow[] {
  const cumulative = summarizeByUser(cumulativeRows, topModelLimit)
  const today = summarizeByUser(todayRows, topModelLimit)

  const keys = new Set<string>([...cumulative.keys(), ...today.keys()])
  const rows: UserUsageRow[] = []

  for (const key of keys) {
    const cum = cumulative.get(key)
    const tod = today.get(key)
    const base = cum ?? tod
    if (!base) continue
    rows.push({
      ...base,
      today: tod ?? null,
    })
  }

  return rows.sort((a, b) => b.tokenUsed - a.tokenUsed)
}

/** 按某个维度（模型 / 分组）汇总分布，用于环形图与明细表。 */
export interface DistributionSlice {
  name: string
  tokenUsed: number
  count: number
  quota: number
}

export function summarizeDistribution(
  rows: FlowQuotaDataItem[],
  dimension: 'model' | 'group'
): DistributionSlice[] {
  const map = new Map<string, DistributionSlice>()
  for (const row of rows) {
    const name =
      (dimension === 'model' ? row.model_name : row.use_group) || 'unknown'
    let slice = map.get(name)
    if (!slice) {
      slice = { name, tokenUsed: 0, count: 0, quota: 0 }
      map.set(name, slice)
    }
    slice.tokenUsed += Number(row.token_used) || 0
    slice.count += Number(row.count) || 0
    slice.quota += Number(row.quota) || 0
  }
  return [...map.values()].sort((a, b) => b.tokenUsed - a.tokenUsed)
}

/** 区间总量，用于 KPI 卡。 */
export interface UsageTotals {
  tokenUsed: number
  count: number
  quota: number
  activeUsers: number
}

export function sumTotals(rows: FlowQuotaDataItem[]): UsageTotals {
  const users = new Set<string>()
  let tokenUsed = 0
  let count = 0
  let quota = 0
  for (const row of rows) {
    users.add(userKey(row))
    tokenUsed += Number(row.token_used) || 0
    count += Number(row.count) || 0
    quota += Number(row.quota) || 0
  }
  return { tokenUsed, count, quota, activeUsers: users.size }
}

/** 取某个指标下，分布列表里的数值，配合分段切换使用。 */
export function metricValue(
  slice: DistributionSlice,
  metric: FlowMetric
): number {
  switch (metric) {
    case 'tokens':
      return slice.tokenUsed
    case 'requests':
      return slice.count
    default:
      return slice.quota
  }
}

/** 单个维度（模型 / 分组 / 渠道）的用量统计。 */
export interface DimensionStat {
  name: string
  tokenUsed: number
  count: number
  quota: number
}

/** 某个用户在某个区间内的多维明细。 */
export interface PeriodDetail {
  models: DimensionStat[]
  groups: DimensionStat[]
  channels: DimensionStat[]
}

/** 用户展开行里展示的明细：今日与累计各一份。 */
export interface UserUsageDetail {
  key: string
  today: PeriodDetail
  cumulative: PeriodDetail
}

type DimensionMaps = {
  models: Map<string, DimensionStat>
  groups: Map<string, DimensionStat>
  channels: Map<string, DimensionStat>
}

function accumulateDimension(
  map: Map<string, DimensionStat>,
  name: string,
  row: FlowQuotaDataItem
) {
  const safeName = name || 'unknown'
  let stat = map.get(safeName)
  if (!stat) {
    stat = { name: safeName, tokenUsed: 0, count: 0, quota: 0 }
    map.set(safeName, stat)
  }
  stat.tokenUsed += Number(row.token_used) || 0
  stat.count += Number(row.count) || 0
  stat.quota += Number(row.quota) || 0
}

function toSortedStats(map: Map<string, DimensionStat>): DimensionStat[] {
  return [...map.values()].sort((a, b) => b.tokenUsed - a.tokenUsed)
}

function groupByUser(rows: FlowQuotaDataItem[]): Map<string, DimensionMaps> {
  const result = new Map<string, DimensionMaps>()
  for (const row of rows) {
    const key = userKey(row)
    let entry = result.get(key)
    if (!entry) {
      entry = {
        models: new Map(),
        groups: new Map(),
        channels: new Map(),
      }
      result.set(key, entry)
    }
    accumulateDimension(entry.models, row.model_name || 'unknown', row)
    accumulateDimension(entry.groups, row.use_group || 'unknown', row)
    accumulateDimension(
      entry.channels,
      row.channel_name || row.node_name || 'unknown',
      row
    )
  }
  return result
}

function toPeriodDetail(entry: DimensionMaps | undefined): PeriodDetail {
  if (!entry) return { models: [], groups: [], channels: [] }
  return {
    models: toSortedStats(entry.models),
    groups: toSortedStats(entry.groups),
    channels: toSortedStats(entry.channels),
  }
}

/**
 * 构建每个用户的展开明细：按模型 / 分组 / 渠道三个维度分别汇总今日与累计用量。
 * 供用户用量总表点击行展开时使用。
 */
export function buildUserUsageDetails(
  cumulativeRows: FlowQuotaDataItem[],
  todayRows: FlowQuotaDataItem[]
): Map<string, UserUsageDetail> {
  const cumulative = groupByUser(cumulativeRows)
  const today = groupByUser(todayRows)
  const keys = new Set<string>([...cumulative.keys(), ...today.keys()])

  const result = new Map<string, UserUsageDetail>()
  for (const key of keys) {
    result.set(key, {
      key,
      cumulative: toPeriodDetail(cumulative.get(key)),
      today: toPeriodDetail(today.get(key)),
    })
  }
  return result
}

/**
 * 计算「今日」自然日的时间戳区间（本地时区 00:00:00 到当下）。
 * 用于「每个用户今日 token 用量」口径。
 */
export function todayRange(now: Date = new Date()): {
  start: number
  end: number
} {
  const start = new Date(now)
  start.setHours(0, 0, 0, 0)
  const end = new Date(now)
  return {
    start: Math.floor(start.getTime() / 1000),
    end: Math.floor(end.getTime() / 1000),
  }
}
