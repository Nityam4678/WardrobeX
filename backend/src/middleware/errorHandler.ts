import type { ErrorRequestHandler } from 'express'
import { AppError } from '../utils/AppError.js'

export const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
  if (error instanceof AppError) {
    return res.status(error.statusCode).json({
      success: false,
      error: {
        message: error.message,
        ...(error.details ? { details: error.details } : {}),
      },
    })
  }

  if (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    error.code === 11000
  ) {
    return res.status(409).json({
      success: false,
      error: { message: 'An account with this email already exists.' },
    })
  }

  console.error(error)
  return res.status(500).json({
    success: false,
    error: { message: 'An unexpected error occurred.' },
  })
}
