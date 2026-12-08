import cors from '@fastify/cors'
import fastifyStatic from '@fastify/static'
import Fastify, { type FastifyError } from 'fastify'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'

import { config } from './config.js'
import { menuRoutes } from './routes/menus.js'
import { ticketRoutes } from './routes/tickets.js'

const app = Fastify({
  logger: {
    level: process.env.LOG_LEVEL ?? 'info',
    transport:
      process.env.NODE_ENV === 'production'
        ? undefined
        : { target: 'pino-pretty', options: { translateTime: 'HH:MM:ss', ignore: 'pid,hostname' } },
  },
  // Nginx terminates TLS and forwards; trust it for client IP logging.
  trustProxy: true,
  bodyLimit: 512 * 1024,
})

if (config.corsOrigins.length > 0) {
  // Only needed when the SPA is served from a different origin than this API.
  // In the intended deployment Nginx makes them same-origin and this stays off.
  await app.register(cors, {
    origin: config.corsOrigins,
    credentials: true,
  })
}

app.get('/health', async () => ({ success: true, service: 'pay-hub-api' }))

/**
 * When the SPA build is shipped in the same image, this service also serves it.
 * That is the single-container deployment: Nginx only has to proxy one upstream.
 * In the split deployment the directory is absent and everything below is a
 * no-op.
 */
const publicDir = resolve(process.env.PUBLIC_DIR ?? './public')
const servesSpa = existsSync(resolve(publicDir, 'index.html'))

if (servesSpa) {
  await app.register(fastifyStatic, { root: publicDir })
}

await app.register(menuRoutes, { prefix: '/custom-api' })
await app.register(ticketRoutes, { prefix: '/custom-api' })

app.setErrorHandler((error: FastifyError, request, reply) => {
  request.log.error({ err: error }, 'unhandled error')
  reply.code(error.statusCode ?? 500).send({
    success: false,
    message: error.statusCode && error.statusCode < 500 ? error.message : 'Internal error',
  })
})

app.setNotFoundHandler((request, reply) => {
  // API paths must never fall through to index.html: a mistyped endpoint
  // should be a JSON 404, not a 200 with the SPA shell.
  const isApiPath =
    request.url.startsWith('/custom-api') || request.url.startsWith('/health')

  if (!isApiPath && servesSpa && request.method === 'GET') {
    return reply.sendFile('index.html')
  }

  reply.code(404).send({ success: false, message: 'Not found' })
})

async function shutdown(signal: string) {
  app.log.info({ signal }, 'shutting down')
  await app.close()
  process.exit(0)
}

process.on('SIGTERM', () => void shutdown('SIGTERM'))
process.on('SIGINT', () => void shutdown('SIGINT'))

try {
  await app.listen({ port: config.port, host: config.host })
  app.log.info(`pay-hub-api listening on ${config.host}:${config.port}`)
} catch (error) {
  app.log.error(error)
  process.exit(1)
}
