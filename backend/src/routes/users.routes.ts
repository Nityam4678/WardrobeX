import { Router } from 'express'
import { getProfile, updateProfile } from '../controllers/users.controller.js'
import { authenticate } from '../middleware/authenticate.js'

export const usersRouter = Router()

usersRouter.use(authenticate)
usersRouter.get('/profile', getProfile)
usersRouter.put('/profile', updateProfile)
