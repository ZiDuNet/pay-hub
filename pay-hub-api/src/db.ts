import { DatabaseSync } from 'node:sqlite'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

import { config } from './config.js'

mkdirSync(config.dataDir, { recursive: true })

/**
 * Uses Node's built-in SQLite (22.5+). No native module is compiled or shipped,
 * which keeps the Docker image small and avoids ABI mismatches between the
 * package manager that installs dependencies and the runtime that executes them.
 */
export const db = new DatabaseSync(join(config.dataDir, 'app.db'))

// WAL keeps reads non-blocking while an admin saves a menu change.
db.exec('PRAGMA journal_mode = WAL')
db.exec('PRAGMA synchronous = NORMAL')
db.exec('PRAGMA foreign_keys = ON')

db.exec(`
  CREATE TABLE IF NOT EXISTS app_settings (
    key        TEXT PRIMARY KEY,
    value      TEXT NOT NULL,
    updated_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS admin_audit (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id    INTEGER,
    username   TEXT,
    action     TEXT NOT NULL,
    detail     TEXT,
    created_at INTEGER NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_admin_audit_created
    ON admin_audit (created_at DESC);
`)

export const SETTING_CUSTOM_MENUS = 'custom-menus'

/** Empty but valid config: sidebar renders no custom groups. */
export const EMPTY_MENUS_JSON = JSON.stringify({ version: 1, groups: [] })

const selectSetting = db.prepare('SELECT value FROM app_settings WHERE key = ?')
const upsertSetting = db.prepare(
  `INSERT INTO app_settings (key, value, updated_at)
   VALUES (?, ?, ?)
   ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
)
const insertAudit = db.prepare(
  'INSERT INTO admin_audit (user_id, username, action, detail, created_at) VALUES (?, ?, ?, ?, ?)'
)

export function getSetting(key: string): string | null {
  const row = selectSetting.get(key) as { value: string } | undefined
  return row?.value ?? null
}

export function setSetting(key: string, value: string): void {
  upsertSetting.run(key, value, Date.now())
}

export function recordAudit(
  userId: number | null,
  username: string | null,
  action: string,
  detail: string | null
): void {
  insertAudit.run(userId, username, action, detail, Date.now())
}