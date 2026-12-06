import cors from '@fastify/cors'
import Fastify, { type FastifyError } from 'fastify'

import { config } from './config.js'
import { menuRoutes } from './routes/menus.js'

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

await app.register(menuRoutes, { prefix: '/custom-api' })

app.setErrorHandler((error: FastifyError, request, reply) => {
  request.log.error({ err: error }, 'unhandled error')
  reply.code(error.statusCode ?? 500).send({
    success: false,
    message: error.statusCode && error.statusCode < 500 ? error.message : 'Internal error',
  })
})

app.setNotFoundHandler((request, reply) => {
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