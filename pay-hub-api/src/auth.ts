import { config, ROLE_ADMIN } from './config.js'

export type SessionUser = {
  id: number
  username: string
  role: number
}

type CacheEntry = {
  user: SessionUser
  expiresAt: number
}

/**
 * Verified token -> user cache.
 *
 * Every admin request would otherwise cost one round trip to new-api. 60s is
 * short enough that a revoked token stops working promptly, and long enough to
 * cover a burst of edits from one admin.
 */
const cache = new Map<string, CacheEntry>()

export function extractBearer(header: string | undefined): string | null {
  if (!header) return null
  const match = /^Bearer\s+(.+)$/i.exec(header.trim())
  return match?.[1] ?? null
}

/**
 * Resolve the caller by asking new-api who the token belongs to.
 *
 * This service holds no secrets of its own: if new-api revokes the token, the
 * next check fails automatically. Returns null for anything that is not a
 * usable, authenticated session.
 */
export async function resolveUser(token: string): Promise<SessionUser | null> {
  const now = Date.now()
  const cached = cache.get(token)
  if (cached && cached.expiresAt > now) {
    return cached.user
  }
  cache.delete(token)

  try {
    const response = await fetch(`${config.newApiBaseUrl}/api/user/self`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(config.verifyTimeoutMs),
    })

    if (!response.ok) {
      return null
    }

    const body = (await response.json()) as {
      success?: boolean
      data?: { id?: number; username?: string; role?: number }
    }

    const id = Number(body?.data?.id ?? 0)
    if (!body?.success || !id) {
      return null
    }

    const user: SessionUser = {
      id,
      username: String(body.data?.username ?? ''),
      role: Number(body.data?.role ?? 0),
    }

    cache.set(token, { user, expiresAt: now + config.roleCacheTtlMs })
    return user
  } catch {
    // Upstream unreachable: treat as unauthenticated rather than guessing.
    return null
  }
}

export function isAdmin(user: SessionUser): boolean {
  return user.role >= ROLE_ADMIN
}

/** Drop a token early, e.g. after the caller signs out. */
export function forgetToken(token: string): void {
  cache.delete(token)
}
