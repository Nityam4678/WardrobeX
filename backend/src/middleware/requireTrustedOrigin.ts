import type { RequestHandler } from 'express'
import { env } from '../config/env.js'
import { AppError } from '../utils/AppError.js'

const trustedOrigin = new URL(env.CLIENT_ORIGIN).origin

export const requireTrustedOrigin: RequestHandler = (req, _res, next) => {
  const origin = req.get('origin')
  if (origin && origin !== trustedOrigin) {
    return next(new AppError(403, 'This request origin is not allowed.'))
  }
  return next()
}
