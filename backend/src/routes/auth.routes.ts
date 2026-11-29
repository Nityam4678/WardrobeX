import { Router } from 'express'
import { authenticate } from '../middleware/authenticate.js'
import { requireTrustedOrigin } from '../middleware/requireTrustedOrigin.js'
import {
  forgotPassword,
  login,
  logout,
  me,
  refresh,
  register,
  resetPassword,
} from '../controllers/auth.controller.js'

export const authRouter = Router()

authRouter.post('/register', register)
authRouter.post('/login', login)
authRouter.post('/refresh', requireTrustedOrigin, refresh)
authRouter.post('/logout', requireTrustedOrigin, logout)
authRouter.post('/forgot-password', forgotPassword)
authRouter.post('/reset-password', resetPassword)
authRouter.get('/me', authenticate, me)
