/**
 * Runtime configuration. Everything is environment-driven so the same image can
 * run in dev and in Docker without code changes.
 */
export const config = {
  port: Number(process.env.PORT ?? 13002),
  host: process.env.HOST ?? '0.0.0.0',

  /** Where app.db lives. Mount this as a volume in Docker. */
  dataDir: process.env.DATA_DIR ?? './data',

  /** Upstream new-api used to verify bearer tokens. */
  newApiBaseUrl: (process.env.NEW_API_BASE_URL ?? 'http://127.0.0.1:3001').replace(
    /\/+$/,
    ''
  ),

  /** How long a verified token -> role mapping is cached, in ms. */
  roleCacheTtlMs: Number(process.env.ROLE_CACHE_TTL_MS ?? 60_000),

  /** Timeout for the upstream verification call, in ms. */
  verifyTimeoutMs: Number(process.env.VERIFY_TIMEOUT_MS ?? 5_000),

  /**
   * Comma-separated browser origins allowed to call this service directly.
   * Empty means "same-origin only", which is the intended production setup:
   * Nginx serves the SPA and proxies /custom-api to us, so no CORS is needed.
   */
  corsOrigins: (process.env.CORS_ORIGINS ?? '')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean),
} as const

export const ROLE_ADMIN = 10
