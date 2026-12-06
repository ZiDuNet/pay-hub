import type { FastifyPluginAsync } from 'fastify'
import { z } from 'zod'

import { extractBearer, isAdmin, resolveUser, type SessionUser } from '../auth.js'
import {
  EMPTY_MENUS_JSON,
  getSetting,
  recordAudit,
  setSetting,
  SETTING_CUSTOM_MENUS,
} from '../db.js'
import { findDuplicateIds, menusConfigSchema } from '../schema.js'

const putBodySchema = z.object({
  config: menusConfigSchema,
})

type Failure = {
  success: false
  message: string
  issues?: { path: string; message: string }[]
}

function fail(message: string, issues?: Failure['issues']): Failure {
  return { success: false, message, ...(issues ? { issues } : {}) }
}

/**
 * Require an authenticated admin, verified against new-api.
 *
 * Returns the resolved user so the handler can write an audit entry.
 */
async function requireAdmin(
  authorization: string | undefined
): Promise<{ user: SessionUser } | { error: Failure; status: number }> {
  const token = extractBearer(authorization)
  if (!token) {
    return { error: fail('Missing bearer token'), status: 401 }
  }

  const user = await resolveUser(token)
  if (!user) {
    return { error: fail('Invalid or expired session'), status: 401 }
  }

  if (!isAdmin(user)) {
    return { error: fail('Administrator role required'), status: 403 }
  }

  return { user }
}

function readMenus(): unknown {
  const raw = getSetting(SETTING_CUSTOM_MENUS)
  if (!raw) {
    return JSON.parse(EMPTY_MENUS_JSON)
  }

  try {
    return JSON.parse(raw)
  } catch {
    // Corrupted row: serve the empty config rather than breaking the sidebar.
    return JSON.parse(EMPTY_MENUS_JSON)
  }
}

export const menuRoutes: FastifyPluginAsync = async (app) => {
  /**
   * Public: the sidebar renders for signed-out visitors too, and menu entries
   * are not sensitive. Only the write path is privileged.
   */
  app.get('/menus', async (_request, reply) => {
    reply.header('Cache-Control', 'no-store')
    return { success: true, data: readMenus() }
  })

  /**
   * Admin: validate without persisting, so the editor can show errors live.
   */
  app.post('/menus/validate', async (request, reply) => {
    const auth = await requireAdmin(request.headers.authorization)
    if ('error' in auth) {
      reply.code(auth.status)
      return auth.error
    }

    const parsed = putBodySchema.safeParse(request.body)
    if (!parsed.success) {
      reply.code(400)
      return fail(
        'Invalid menu configuration',
        parsed.error.issues.map((issue) => ({
          path: issue.path.join('.'),
          message: issue.message,
        }))
      )
    }

    const duplicates = findDuplicateIds(parsed.data.config)
    if (duplicates.length > 0) {
      reply.code(400)
      return fail('Duplicate identifiers', duplicates.map((id) => ({ path: id, message: 'duplicate id' })))
    }

    return { success: true, data: { normalized: parsed.data.config } }
  })

  /**
   * Admin: replace the whole configuration.
   *
   * The payload is a complete document, not a patch: the editor always sends
   * the full tree, which keeps ordering and deletion semantics unambiguous.
   */
  app.put('/menus', async (request, reply) => {
    const auth = await requireAdmin(request.headers.authorization)
    if ('error' in auth) {
      reply.code(auth.status)
      return auth.error
    }

    const parsed = putBodySchema.safeParse(request.body)
    if (!parsed.success) {
      reply.code(400)
      return fail(
        'Invalid menu configuration',
        parsed.error.issues.map((issue) => ({
          path: issue.path.join('.'),
          message: issue.message,
        }))
      )
    }

    const duplicates = findDuplicateIds(parsed.data.config)
    if (duplicates.length > 0) {
      reply.code(400)
      return fail('Duplicate identifiers', duplicates.map((id) => ({ path: id, message: 'duplicate id' })))
    }

    const config = parsed.data.config
    setSetting(SETTING_CUSTOM_MENUS, JSON.stringify(config))

    recordAudit(
      auth.user.id,
      auth.user.username,
      'menus.update',
      `groups=${config.groups.length} menus=${config.groups.reduce((total, group) => total + group.menus.length, 0)}`
    )

    return { success: true, data: config }
  })
}