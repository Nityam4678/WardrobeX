import type { RequestHandler } from 'express'
import jwt from 'jsonwebtoken'
import { env } from '../config/env.js'
import { User } from '../models/User.js'
import { AppError } from '../utils/AppError.js'

export const authenticate: RequestHandler = async (req, _res, next) => {
  const authorization = req.header('authorization')
  const accessToken = authorization?.match(/^Bearer\s+(.+)$/i)?.[1]

  if (!accessToken) {
    return next(new AppError(401, 'Authentication is required.'))
  }

  try {
    const payload = jwt.verify(accessToken, env.JWT_ACCESS_SECRET)
    if (
      typeof payload === 'string' ||
      payload.tokenUse !== 'access' ||
      typeof payload.sub !== 'string' ||
      typeof payload.sessionVersion !== 'number'
    ) {
      return next(new AppError(401, 'Access token is invalid or expired.'))
    }

    const user = await User.findById(payload.sub).select('sessionVersion')
    if (!user || user.sessionVersion !== payload.sessionVersion) {
      return next(new AppError(401, 'Access token is invalid or expired.'))
    }

    req.authUserId = payload.sub
    return next()
  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError) {
      return next(new AppError(401, 'Access token is invalid or expired.'))
    }
    return next(error)
  }
}

export function requireUserId(req: Express.Request): string {
  if (!req.authUserId) {
    throw new AppError(401, 'Authentication is required.')
  }
  return req.authUserId
}
