import { createHash, randomBytes } from 'node:crypto'
import bcrypt from 'bcryptjs'
import type { Request, RequestHandler } from 'express'
import jwt from 'jsonwebtoken'
import { env, smtpConfigured } from '../config/env.js'
import { User } from '../models/User.js'
import {
  clearRefreshCookie,
  createAuthSession,
  matchesStoredToken,
  REFRESH_COOKIE_NAME,
  toPublicUser,
} from '../services/authTokens.js'
import { sendPasswordResetEmail } from '../services/passwordResetEmail.js'
import { AppError } from '../utils/AppError.js'
import { sendSuccess } from '../utils/apiResponse.js'
import { validateBody } from '../utils/validateBody.js'
import {
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
} from '../validators/auth.validators.js'
import { requireUserId } from '../middleware/authenticate.js'

const PASSWORD_HASH_ROUNDS = 12
const PASSWORD_RESET_TTL_MS = 30 * 60 * 1000

function hashResetToken(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}

function getRefreshToken(req: Request): string | undefined {
  const token: unknown = req.cookies?.[REFRESH_COOKIE_NAME]
  return typeof token === 'string' ? token : undefined
}

export const register: RequestHandler = async (req, res) => {
  const input = validateBody(registerSchema, req.body)
  const passwordHash = await bcrypt.hash(input.password, PASSWORD_HASH_ROUNDS)
  const user = await User.create({
    name: input.name,
    email: input.email,
    passwordHash,
  })

  return sendSuccess(res, await createAuthSession(user, res), 201)
}

export const login: RequestHandler = async (req, res) => {
  const input = validateBody(loginSchema, req.body)
  const user = await User.findOne({ email: input.email }).select(
    '+passwordHash +refreshTokenHash +refreshTokenExpiresAt',
  )
  const passwordMatches = user
    ? await bcrypt.compare(input.password, user.passwordHash)
    : await bcrypt.hash(input.password, PASSWORD_HASH_ROUNDS).then(() => false)

  if (!user || !passwordMatches) {
    throw new AppError(401, 'Email or password is incorrect.')
  }

  return sendSuccess(res, await createAuthSession(user, res))
}

export const refresh: RequestHandler = async (req, res) => {
  const refreshToken = getRefreshToken(req)
  if (!refreshToken) {
    clearRefreshCookie(res)
    return res.status(204).end()
  }

  let payload: string | jwt.JwtPayload
  try {
    payload = jwt.verify(refreshToken, env.JWT_REFRESH_SECRET)
  } catch (error) {
    clearRefreshCookie(res)
    if (error instanceof jwt.JsonWebTokenError) {
      throw new AppError(401, 'Refresh token is invalid or expired.')
    }
    throw error
  }

  if (
    typeof payload === 'string' ||
    payload.tokenUse !== 'refresh' ||
    typeof payload.sub !== 'string' ||
    typeof payload.sessionVersion !== 'number'
  ) {
    clearRefreshCookie(res)
    throw new AppError(401, 'Refresh token is invalid or expired.')
  }

  const user = await User.findById(payload.sub).select(
    '+refreshTokenHash +refreshTokenExpiresAt',
  )
  if (
    !user ||
    user.sessionVersion !== payload.sessionVersion ||
    !matchesStoredToken(refreshToken, user.refreshTokenHash) ||
    !user.refreshTokenExpiresAt ||
    user.refreshTokenExpiresAt.getTime() <= Date.now()
  ) {
    clearRefreshCookie(res)
    throw new AppError(401, 'Refresh token is invalid or expired.')
  }

  return sendSuccess(res, await createAuthSession(user, res))
}

export const logout: RequestHandler = async (req, res) => {
  const refreshToken = getRefreshToken(req)
  if (refreshToken) {
    try {
      const payload = jwt.verify(refreshToken, env.JWT_REFRESH_SECRET)
      if (
        typeof payload !== 'string' &&
        payload.tokenUse === 'refresh' &&
        typeof payload.sub === 'string' &&
        typeof payload.sessionVersion === 'number'
      ) {
        const user = await User.findById(payload.sub).select('+refreshTokenHash')
        if (
          user &&
          user.sessionVersion === payload.sessionVersion &&
          matchesStoredToken(refreshToken, user.refreshTokenHash)
        ) {
          user.sessionVersion += 1
          user.refreshTokenHash = null
          user.refreshTokenExpiresAt = null
          await user.save()
        }
      }
    } catch (error) {
      if (!(error instanceof jwt.JsonWebTokenError)) throw error
    }
  }

  clearRefreshCookie(res)
  return res.status(204).end()
}

export const me: RequestHandler = async (req, res) => {
  const user = await User.findById(requireUserId(req))
  if (!user) throw new AppError(401, 'User account is no longer available.')
  return sendSuccess(res, toPublicUser(user))
}

export const forgotPassword: RequestHandler = async (req, res) => {
  const { email } = validateBody(forgotPasswordSchema, req.body)
  if (!smtpConfigured) {
    throw new AppError(503, 'Password reset email is not configured.')
  }

  const user = await User.findOne({ email }).select(
    '+passwordResetTokenHash +passwordResetExpiresAt',
  )

  if (user) {
    const resetToken = randomBytes(32).toString('hex')
    user.passwordResetTokenHash = hashResetToken(resetToken)
    user.passwordResetExpiresAt = new Date(Date.now() + PASSWORD_RESET_TTL_MS)
    await user.save()

    try {
      await sendPasswordResetEmail(email, resetToken)
    } catch (error) {
      user.passwordResetTokenHash = null
      user.passwordResetExpiresAt = null
      await user.save()
      console.error('Password reset email delivery failed:', error)
      throw new AppError(
        503,
        'Password reset email could not be sent. Please try again later.',
      )
    }
  }

  return sendSuccess(res, {
    message:
      'If an account exists for this email, password reset instructions will be sent.',
  })
}

export const resetPassword: RequestHandler = async (req, res) => {
  const input = validateBody(resetPasswordSchema, req.body)
  const user = await User.findOne({
    passwordResetTokenHash: hashResetToken(input.token),
    passwordResetExpiresAt: { $gt: new Date() },
  }).select('+passwordResetTokenHash +passwordResetExpiresAt')

  if (!user) {
    throw new AppError(400, 'Password reset link is invalid or expired.')
  }

  user.passwordHash = await bcrypt.hash(input.password, PASSWORD_HASH_ROUNDS)
  user.passwordResetTokenHash = null
  user.passwordResetExpiresAt = null
  user.sessionVersion += 1
  user.refreshTokenHash = null
  user.refreshTokenExpiresAt = null
  await user.save()
  clearRefreshCookie(res)

  return sendSuccess(res, { message: 'Password has been reset. Please sign in.' })
}
