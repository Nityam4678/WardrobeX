import { Router } from 'express'
import mongoose from 'mongoose'
import { sendSuccess } from '../utils/apiResponse.js'

export const healthRouter = Router()

healthRouter.get('/', (_req, res) => {
  const databaseConnected = mongoose.connection.readyState === 1
  if (!databaseConnected) {
    return res.status(503).json({
      success: false,
      error: { message: 'Database is unavailable.' },
    })
  }
  return sendSuccess(res, {
    status: 'ok',
    service: 'wardrobex-api',
    database: 'connected',
  })
})
