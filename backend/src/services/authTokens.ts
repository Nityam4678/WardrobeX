import { createHash, randomUUID, timingSafeEqual } from 'node:crypto'
import jwt from 'jsonwebtoken'
import type { Response } from 'express'
import { env } from '../config/env.js'
import type { UserDocument } from '../models/User.js'

export const REFRESH_COOKIE_NAME = 'wardrobex_refresh'

export interface PublicUser {
  id: string
  name: string
  email: string
  createdAt: string
}

export interface AuthSession {
  accessToken: string
  user: PublicUser
}

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}

function cookieOptions() {
  return {
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite: env.REFRESH_COOKIE_SAME_SITE,
    path: '/api/auth',
  } as const
}

export function setRefreshCookie(res: Response, token: string): void {
  res.cookie(REFRESH_COOKIE_NAME, token, {
    ...cookieOptions(),
    maxAge: env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000,
  })
}

export function clearRefreshCookie(res: Response): void {
  res.clearCookie(REFRESH_COOKIE_NAME, cookieOptions())
}

export function matchesStoredToken(token: string, storedHash: string | null): boolean {
  if (!storedHash) return false
  const presentedHash = Buffer.from(hashToken(token), 'hex')
  const savedHash = Buffer.from(storedHash, 'hex')
  return (
    presentedHash.length === savedHash.length && timingSafeEqual(presentedHash, savedHash)
  )
}

export function toPublicUser(user: UserDocument): PublicUser {
  if (!user.createdAt) {
    throw new Error('Persisted user is missing its creation timestamp.')
  }

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    createdAt: user.createdAt.toISOString(),
  }
}

export async function createAuthSession(
  user: UserDocument,
  res: Response,
): Promise<AuthSession> {
  user.sessionVersion += 1
  const accessToken = jwt.sign(
    {
      tokenUse: 'access',
      jti: randomUUID(),
      sessionVersion: user.sessionVersion,
    },
    env.JWT_ACCESS_SECRET,
    {
      subject: user.id,
      expiresIn: env.ACCESS_TOKEN_TTL_SECONDS,
    },
  )
  const refreshToken = jwt.sign(
    {
      tokenUse: 'refresh',
      jti: randomUUID(),
      sessionVersion: user.sessionVersion,
    },
    env.JWT_REFRESH_SECRET,
    {
      subject: user.id,
      expiresIn: env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60,
    },
  )

  user.refreshTokenHash = hashToken(refreshToken)
  user.refreshTokenExpiresAt = new Date(
    Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000,
  )
  await user.save()
  setRefreshCookie(res, refreshToken)

  return { accessToken, user: toPublicUser(user) }
}
