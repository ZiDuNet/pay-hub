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

/**
 * 工单表。
 *
 * `username` 是冗余的：管理员列表按用户筛/看时不必再调 new-api。
 * 两个 unread 标记承担菜单角标，取反即"已读"。
 */
const TICKET_SCHEMA = `
  CREATE TABLE IF NOT EXISTS tickets (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id       INTEGER NOT NULL,
    username      TEXT NOT NULL,
    title         TEXT NOT NULL,
    category      TEXT NOT NULL,
    status        TEXT NOT NULL DEFAULT 'open',
    unread_admin  INTEGER NOT NULL DEFAULT 1,
    unread_user   INTEGER NOT NULL DEFAULT 0,
    created_at    INTEGER NOT NULL,
    updated_at    INTEGER NOT NULL,
    closed_at     INTEGER,
    closed_by     TEXT
  );
  CREATE INDEX IF NOT EXISTS idx_tickets_user ON tickets(user_id, updated_at DESC);
  CREATE INDEX IF NOT EXISTS idx_tickets_status ON tickets(status, updated_at DESC);

  CREATE TABLE IF NOT EXISTS ticket_messages (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    ticket_id   INTEGER NOT NULL,
    author_id   INTEGER NOT NULL,
    author_name TEXT NOT NULL,
    author_role TEXT NOT NULL,
    body        TEXT NOT NULL,
    created_at  INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_ticket_messages ON ticket_messages(ticket_id, id);

  CREATE TABLE IF NOT EXISTS ticket_attachments (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    ticket_id    INTEGER NOT NULL,
    message_id   INTEGER,
    filename     TEXT NOT NULL,
    original_name TEXT NOT NULL,
    mime_type    TEXT NOT NULL,
    size         INTEGER NOT NULL,
    created_at   INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_ticket_attachments ON ticket_attachments(ticket_id);
`

db.exec(TICKET_SCHEMA)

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