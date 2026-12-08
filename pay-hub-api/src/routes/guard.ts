import type { FastifyReply, FastifyRequest } from 'fastify'

import { extractBearer, resolveUser, type SessionUser } from '../auth.js'

/**
 * 工单路由共用的鉴权。
 *
 * 与菜单路由的区别：菜单写操作要求管理员，工单绝大多数操作**任何登录用户**
 * 都能做（提交、看自己的、删自己的），所以返回用户而不是抛错，由调用方
 * 继续做归属判断。
 */
export async function requireUser(
  request: FastifyRequest,
  reply: FastifyReply
): Promise<SessionUser | null> {
  const token = extractBearer(request.headers.authorization)
  if (!token) {
    request.log.warn({ url: request.url }, 'auth: no bearer token')
    reply.code(401).send({ success: false, message: 'Missing bearer token' })
    return null
  }

  const user = await resolveUser(token)
  if (!user) {
    // 只记前缀，够判断"是不是同一套 token"，又不至于把凭据写进日志
    request.log.warn(
      { url: request.url, tokenPrefix: token.slice(0, 10) },
      'auth: upstream rejected token'
    )
    reply.code(401).send({ success: false, message: 'Invalid token' })
    return null
  }

  return user
}
