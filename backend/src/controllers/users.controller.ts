import type { RequestHandler } from 'express'
import { User } from '../models/User.js'
import { toPublicUser } from '../services/authTokens.js'
import { AppError } from '../utils/AppError.js'
import { sendSuccess } from '../utils/apiResponse.js'
import { validateBody } from '../utils/validateBody.js'
import { updateProfileSchema } from '../validators/auth.validators.js'
import { requireUserId } from '../middleware/authenticate.js'

export const getProfile: RequestHandler = async (req, res) => {
  const user = await User.findById(requireUserId(req))
  if (!user) throw new AppError(404, 'User profile was not found.')
  return sendSuccess(res, toPublicUser(user))
}

export const updateProfile: RequestHandler = async (req, res) => {
  const { name } = validateBody(updateProfileSchema, req.body)
  const user = await User.findByIdAndUpdate(
    requireUserId(req),
    { $set: { name } },
    { new: true, runValidators: true },
  )
  if (!user) throw new AppError(404, 'User profile was not found.')
  return sendSuccess(res, toPublicUser(user))
}
