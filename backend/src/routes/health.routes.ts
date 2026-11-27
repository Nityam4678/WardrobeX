import { Router } from 'express'
import mongoose from 'mongoose'
import { sendSuccess } from '../utils/apiResponse.js'

export const healthRouter = Router()

healthRouter.get('/', (_req, res) => {
  return sendSuccess(res, {
    status: 'ok',
    service: 'wardrobex-api',
    database: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
  })
})
