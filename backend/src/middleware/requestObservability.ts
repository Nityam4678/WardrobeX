import { randomUUID } from 'node:crypto'
import type { RequestHandler } from 'express'
import { env } from '../config/env.js'

export const requestObservability: RequestHandler = (req, res, next) => {
  const requestId = randomUUID()
  const startedAt = performance.now()
  res.locals.requestId = requestId
  res.setHeader('X-Request-ID', requestId)

  res.on('finish', () => {
    const durationMs = Math.round(performance.now() - startedAt)
    if (env.NODE_ENV !== 'production' || (res.statusCode < 400 && durationMs < 1000)) {
      return
    }
    console.info(
      JSON.stringify({
        event: 'api_request',
        requestId,
        method: req.method,
        path: req.path,
        statusCode: res.statusCode,
        durationMs,
      }),
    )
  })

  next()
}
