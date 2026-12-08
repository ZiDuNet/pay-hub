import { config } from './config.js'

/**
 * 用户信息旁路查询。
 *
 * 余额、分组、状态都住在 new-api 的库里，`pay-hub-api` 自己不存。管理员看工单
 * 列表时顺手带上，方便判断"这人是不是欠费了"。
 *
 * 只允许管理员触发（路由层已校验）：普通用户看自己的工单没必要多打一次上游。
 */

export type UserInfo = {
  quota: number | null
  group: string | null
  status: number | null
}

type CacheEntry = UserInfo & { expires: number }

const CACHE_TTL_MS = 60_000
const cache = new Map<number, CacheEntry>()

/**
 * 取一个用户的信息。失败返回 null——列表少一列数字，不该让整页报错。
 */
export async function fetchUserInfo(
  token: string,
  userId: number
): Promise<UserInfo | null> {
  const hit = cache.get(userId)
  if (hit && hit.expires > Date.now()) {
    return { quota: hit.quota, group: hit.group, status: hit.status }
  }

  try {
    const response = await fetch(
      `${config.newApiBaseUrl}/api/user/${userId}`,
      {
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(config.verifyTimeoutMs),
      }
    )

    if (!response.ok) return null

    const body = (await response.json()) as {
      success?: boolean
      data?: { quota?: number; group?: string; status?: number }
    }

    if (!body.success || !body.data) return null

    const info: CacheEntry = {
      quota: body.data.quota ?? null,
      group: body.data.group ?? null,
      status: body.data.status ?? null,
      expires: Date.now() + CACHE_TTL_MS,
    }
    cache.set(userId, info)

    return { quota: info.quota, group: info.group, status: info.status }
  } catch {
    return null
  }
}

/** 批量版：按需去重后并发，避免同一个用户被查多次。 */
export async function fetchUserInfos(
  token: string,
  userIds: number[]
): Promise<Map<number, UserInfo | null>> {
  const unique = [...new Set(userIds)]
  const entries = await Promise.all(
    unique.map(async (id) => [id, await fetchUserInfo(token, id)] as const)
  )

  return new Map(entries)
}