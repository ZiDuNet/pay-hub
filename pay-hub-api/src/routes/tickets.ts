import type { FastifyPluginAsync } from 'fastify'
import multipart from '@fastify/multipart'
import { mkdir, rm, writeFile } from 'node:fs/promises'
import { createReadStream } from 'node:fs'
import { join } from 'node:path'
import { createHmac, randomUUID } from 'node:crypto'

import { config, ROLE_ADMIN } from '../config.js'
import { db, recordAudit } from '../db.js'
import { extractBearer } from '../auth.js'
import { fetchUserInfos } from '../user-info.js'
import { requireUser } from './guard.js'

export const TICKET_CATEGORIES = [
  'account',
  'api',
  'model',
  'token',
  'invoice',
  'partner',
  'other',
] as const

export const TICKET_STATUSES = ['open', 'answered', 'closed'] as const

type TicketCategory = (typeof TICKET_CATEGORIES)[number]
type TicketStatus = (typeof TICKET_STATUSES)[number]

type TicketRow = {
  id: number
  user_id: number
  username: string
  title: string
  category: TicketCategory
  status: TicketStatus
  unread_admin: number
  unread_user: number
  created_at: number
  updated_at: number
  closed_at: number | null
  closed_by: string | null
}

type MessageRow = {
  id: number
  ticket_id: number
  author_id: number
  author_name: string
  author_role: 'user' | 'admin'
  body: string
  created_at: number
}

const MAX_TITLE = 120
const MAX_BODY = 5000
const MAX_FILES = 6
const MAX_FILE_BYTES = 10 * 1024 * 1024
const ALLOWED_MIME = [
  'image/png',
  'image/jpeg',
  'image/gif',
  'image/webp',
]

/**
 * 附件通过签名 URL 访问。
 *
 * `<img src>` 和 `<a href>` 都发不出 Authorization 头，所以图片回显不能依赖
 * Bearer 鉴权。文件名本身是 UUID，再加上一层 HMAC，既能被浏览器直接加载，
 * 又不会让人靠猜名字翻别人的附件。
 */
const ATTACHMENT_SECRET =
  process.env.ATTACHMENT_SECRET ?? 'pay-hub-attachments-v1'

function signFilename(filename: string): string {
  return createHmac('sha256', ATTACHMENT_SECRET)
    .update(filename)
    .digest('hex')
    .slice(0, 32)
}

function attachmentUrl(ticketId: number, filename: string): string {
  return `/custom-api/tickets/${ticketId}/attachments/${filename}?s=${signFilename(filename)}`
}

/** `DATA_DIR/uploads/tickets/<id>/` — sits inside the mounted volume. */
function ticketDir(ticketId: number): string {
  return join(config.dataDir, 'uploads', 'tickets', String(ticketId))
}

function now(): number {
  return Date.now()
}

function toTicket(row: TicketRow) {
  return {
    id: row.id,
    userId: row.user_id,
    username: row.username,
    title: row.title,
    category: row.category,
    status: row.status,
    unreadForAdmin: row.unread_admin === 1,
    unreadForUser: row.unread_user === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    closedAt: row.closed_at ?? null,
    closedBy: row.closed_by ?? null,
  }
}

function toMessage(row: MessageRow) {
  return {
    id: row.id,
    ticketId: row.ticket_id,
    authorId: row.author_id,
    authorName: row.author_name,
    authorRole: row.author_role,
    body: row.body,
    createdAt: row.created_at,
  }
}

function getTicket(id: number): TicketRow | undefined {
  return db.prepare('SELECT * FROM tickets WHERE id = ?').get(id) as
    | TicketRow
    | undefined
}

function canAccess(ticket: TicketRow, userId: number, isAdmin: boolean) {
  return isAdmin || ticket.user_id === userId
}

/** Deleting a ticket also deletes its attachments from disk. */
async function deleteTicketCascade(ticketId: number): Promise<void> {
  db.prepare('DELETE FROM ticket_attachments WHERE ticket_id = ?').run(ticketId)
  db.prepare('DELETE FROM ticket_messages WHERE ticket_id = ?').run(ticketId)
  db.prepare('DELETE FROM tickets WHERE id = ?').run(ticketId)

  // 目录里只有这个工单的附件，整目录删掉即可。
  await rm(ticketDir(ticketId), { recursive: true, force: true })
}

export const ticketRoutes: FastifyPluginAsync = async (app) => {
  await app.register(multipart, {
    limits: { fileSize: MAX_FILE_BYTES, files: MAX_FILES },
  })

  // ── 角标 ────────────────────────────────────────────────────────────────
  app.get('/tickets/unread', async (request, reply) => {
    const user = await requireUser(request, reply)
    if (!user) return

    const isAdmin = user.role >= ROLE_ADMIN

    const adminRow = db
      .prepare('SELECT COUNT(*) AS c FROM tickets WHERE unread_admin = 1')
      .get() as { c: number }

    const userRow = db
      .prepare(
        'SELECT COUNT(*) AS c FROM tickets WHERE user_id = ? AND unread_user = 1'
      )
      .get(user.id) as { c: number }

    return {
      success: true,
      data: {
        admin: isAdmin ? adminRow.c : 0,
        user: userRow.c,
      },
    }
  })

  // ── 用户侧 ──────────────────────────────────────────────────────────────
  app.get('/tickets', async (request, reply) => {
    const user = await requireUser(request, reply)
    if (!user) return

    const status = (request.query as { status?: string }).status
    const rows = status
      ? (db
          .prepare(
            'SELECT * FROM tickets WHERE user_id = ? AND status = ? ORDER BY updated_at DESC'
          )
          .all(user.id, status) as TicketRow[])
      : (db
          .prepare(
            'SELECT * FROM tickets WHERE user_id = ? ORDER BY updated_at DESC'
          )
          .all(user.id) as TicketRow[])

    return { success: true, data: rows.map(toTicket) }
  })

  app.post('/tickets', async (request, reply) => {
    const user = await requireUser(request, reply)
    if (!user) return

    const body = request.body as {
      title?: string
      category?: string
      body?: string
    }
    const title = (body.title ?? '').trim()
    const message = (body.body ?? '').trim()
    const category = body.category as TicketCategory

    if (!title || title.length > MAX_TITLE) {
      return reply.code(400).send({ success: false, message: '标题长度不合法' })
    }
    if (!message || message.length > MAX_BODY) {
      return reply.code(400).send({ success: false, message: '内容长度不合法' })
    }
    if (!TICKET_CATEGORIES.includes(category)) {
      return reply.code(400).send({ success: false, message: '分类不合法' })
    }

    const ts = now()
    const result = db
      .prepare(
        `INSERT INTO tickets (user_id, username, title, category, status, unread_admin, unread_user, created_at, updated_at)
         VALUES (?, ?, ?, ?, 'open', 1, 0, ?, ?)`
      )
      .run(user.id, user.username, title, category, ts, ts)

    const ticketId = Number(result.lastInsertRowid)

    db.prepare(
      `INSERT INTO ticket_messages (ticket_id, author_id, author_name, author_role, body, created_at)
       VALUES (?, ?, ?, 'user', ?, ?)`
    ).run(ticketId, user.id, user.username, message, ts)

    return { success: true, data: toTicket(getTicket(ticketId)!) }
  })

  app.get('/tickets/:id', async (request, reply) => {
    const user = await requireUser(request, reply)
    if (!user) return

    const id = Number((request.params as { id: string }).id)
    const ticket = getTicket(id)
    if (!ticket) {
      return reply.code(404).send({ success: false, message: 'Not found' })
    }

    const isAdmin = user.role >= ROLE_ADMIN
    if (!canAccess(ticket, user.id, isAdmin)) {
      return reply.code(403).send({ success: false, message: 'Forbidden' })
    }

    // 打开即视为已读
    const column = isAdmin ? 'unread_admin' : 'unread_user'
    db.prepare(`UPDATE tickets SET ${column} = 0 WHERE id = ?`).run(id)

    const messages = db
      .prepare('SELECT * FROM ticket_messages WHERE ticket_id = ? ORDER BY id')
      .all(id) as MessageRow[]

    const attachments = db
      .prepare(
        'SELECT id, filename, original_name, mime_type, size FROM ticket_attachments WHERE ticket_id = ? ORDER BY id'
      )
      .all(id) as Array<{
      id: number
      filename: string
      original_name: string
      mime_type: string
      size: number
    }>

    return {
      success: true,
      data: {
        ticket: toTicket({ ...ticket, [column === 'unread_admin' ? 'unread_admin' : 'unread_user']: 0 }),
        messages: messages.map(toMessage),
        attachments: attachments.map((row) => ({
          id: row.id,
          name: row.original_name,
          url: attachmentUrl(id, row.filename),
          mimeType: row.mime_type,
          size: row.size,
        })),
      },
    }
  })

  app.post('/tickets/:id/messages', async (request, reply) => {
    const user = await requireUser(request, reply)
    if (!user) return

    const id = Number((request.params as { id: string }).id)
    const ticket = getTicket(id)
    if (!ticket) {
      return reply.code(404).send({ success: false, message: 'Not found' })
    }

    const isAdmin = user.role >= ROLE_ADMIN
    if (!canAccess(ticket, user.id, isAdmin)) {
      return reply.code(403).send({ success: false, message: 'Forbidden' })
    }
    if (ticket.status === 'closed') {
      return reply.code(409).send({ success: false, message: '工单已关闭' })
    }

    const body = ((request.body as { body?: string }).body ?? '').trim()
    if (!body || body.length > MAX_BODY) {
      return reply.code(400).send({ success: false, message: '内容长度不合法' })
    }

    const ts = now()
    const role: 'user' | 'admin' = isAdmin ? 'admin' : 'user'

    db.prepare(
      `INSERT INTO ticket_messages (ticket_id, author_id, author_name, author_role, body, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(id, user.id, user.username, role, body, ts)

    // 管理员发言 → 置为已回复并标记用户未读；用户发言 → 重新回到待处理
    if (isAdmin) {
      db.prepare(
        `UPDATE tickets SET status = 'answered', unread_user = 1, unread_admin = 0, updated_at = ? WHERE id = ?`
      ).run(ts, id)
    } else {
      db.prepare(
        `UPDATE tickets SET status = 'open', unread_admin = 1, updated_at = ? WHERE id = ?`
      ).run(ts, id)
    }

    return { success: true }
  })

  app.patch('/tickets/:id', async (request, reply) => {
    const user = await requireUser(request, reply)
    if (!user) return

    const id = Number((request.params as { id: string }).id)
    const ticket = getTicket(id)
    if (!ticket) {
      return reply.code(404).send({ success: false, message: 'Not found' })
    }

    const isAdmin = user.role >= ROLE_ADMIN
    if (!canAccess(ticket, user.id, isAdmin)) {
      return reply.code(403).send({ success: false, message: 'Forbidden' })
    }

    const status = (request.body as { status?: string }).status
    if (!status || !TICKET_STATUSES.includes(status as TicketStatus)) {
      return reply.code(400).send({ success: false, message: '状态不合法' })
    }

    const ts = now()
    const closed = status === 'closed'

    db.prepare(
      `UPDATE tickets SET status = ?, updated_at = ?, closed_at = ?, closed_by = ? WHERE id = ?`
    ).run(
      status,
      ts,
      closed ? ts : null,
      closed ? (isAdmin ? 'admin' : 'user') : null,
      id
    )

    return { success: true }
  })

  app.delete('/tickets/:id', async (request, reply) => {
    const user = await requireUser(request, reply)
    if (!user) return

    const id = Number((request.params as { id: string }).id)
    const ticket = getTicket(id)
    if (!ticket) {
      return reply.code(404).send({ success: false, message: 'Not found' })
    }

    const isAdmin = user.role >= ROLE_ADMIN
    if (!canAccess(ticket, user.id, isAdmin)) {
      return reply.code(403).send({ success: false, message: 'Forbidden' })
    }

    await deleteTicketCascade(id)

    if (isAdmin) {
      recordAudit(user.id, user.username, 'ticket.delete', `id=${id}`)
    }

    return { success: true }
  })

  // ── 附件 ────────────────────────────────────────────────────────────────
  app.post('/tickets/:id/attachments', async (request, reply) => {
    const user = await requireUser(request, reply)
    if (!user) return

    const id = Number((request.params as { id: string }).id)
    const ticket = getTicket(id)
    if (!ticket) {
      return reply.code(404).send({ success: false, message: 'Not found' })
    }

    const isAdmin = user.role >= ROLE_ADMIN
    if (!canAccess(ticket, user.id, isAdmin)) {
      return reply.code(403).send({ success: false, message: 'Forbidden' })
    }

    const file = await request.file()
    if (!file) {
      return reply.code(400).send({ success: false, message: '缺少文件' })
    }
    if (!ALLOWED_MIME.includes(file.mimetype)) {
      return reply.code(415).send({ success: false, message: '不支持的文件类型' })
    }

    const buffer = await file.toBuffer()
    const ext = file.mimetype.split('/')[1] ?? 'bin'
    const filename = `${randomUUID()}.${ext}`
    const dir = ticketDir(id)

    await mkdir(dir, { recursive: true })
    await writeFile(join(dir, filename), buffer)

    const ts = now()
    db.prepare(
      `INSERT INTO ticket_attachments (ticket_id, message_id, filename, original_name, mime_type, size, created_at)
       VALUES (?, NULL, ?, ?, ?, ?, ?)`
    ).run(id, filename, file.filename, file.mimetype, buffer.length, ts)

    return {
      success: true,
      data: {
        url: attachmentUrl(id, filename),
        name: file.filename,
        mimeType: file.mimetype,
        size: buffer.length,
      },
    }
  })

  // 浏览器直接加载的图片不带 Authorization，改由签名校验。
  app.get('/tickets/:id/attachments/:filename', async (request, reply) => {
    const params = request.params as { id: string; filename: string }
    const query = request.query as { s?: string }
    const id = Number(params.id)

    if (!query.s || query.s !== signFilename(params.filename)) {
      return reply.code(403).send({ success: false, message: 'Invalid signature' })
    }

    const row = db
      .prepare(
        'SELECT filename, mime_type FROM ticket_attachments WHERE ticket_id = ? AND filename = ?'
      )
      .get(id, params.filename) as
      | { filename: string; mime_type: string }
      | undefined

    if (!row) {
      return reply.code(404).send({ success: false, message: 'Not found' })
    }

    reply.type(row.mime_type)
    return reply.send(createReadStream(join(ticketDir(id), row.filename)))
  })

  // ── 管理侧 ──────────────────────────────────────────────────────────────
  app.get('/admin/tickets', async (request, reply) => {
    const user = await requireUser(request, reply)
    if (!user) return
    if (user.role < ROLE_ADMIN) {
      return reply.code(403).send({ success: false, message: 'Administrator role required' })
    }

    const query = request.query as { status?: string; category?: string }
    const filters: string[] = []
    const values: string[] = []

    if (query.status) {
      filters.push('status = ?')
      values.push(query.status)
    }
    if (query.category) {
      filters.push('category = ?')
      values.push(query.category)
    }

    const where = filters.length ? `WHERE ${filters.join(' AND ')}` : ''
    const rows = db
      .prepare(`SELECT * FROM tickets ${where} ORDER BY updated_at DESC`)
      .all(...values) as TicketRow[]

    // 工单本身只存 user_id/username；余额这类信息按需旁路查询并缓存 60 秒。
    const token = extractBearer(request.headers.authorization) ?? ''
    const infos = await fetchUserInfos(
      token,
      rows.map((row) => row.user_id)
    )

    return {
      success: true,
      data: rows.map((row) => ({
        ...toTicket(row),
        userInfo: infos.get(row.user_id) ?? null,
      })),
    }
  })
}
