import type { ErrorRequestHandler } from 'express'
import multer from 'multer'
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

  if (error instanceof multer.MulterError) {
    const status = error.code === 'LIMIT_FILE_SIZE' ? 413 : 400
    return res.status(status).json({
      success: false,
      error: {
        message:
          error.code === 'LIMIT_FILE_SIZE'
            ? 'Image files must be 8 MB or smaller.'
            : 'The image upload could not be processed.',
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

  if (
    typeof error === 'object' &&
    error !== null &&
    'type' in error &&
    (error.type === 'entity.parse.failed' || error.type === 'entity.too.large')
  ) {
    const tooLarge = error.type === 'entity.too.large'
    return res.status(tooLarge ? 413 : 400).json({
      success: false,
      error: {
        message: tooLarge
          ? 'JSON requests must be 1 MB or smaller.'
          : 'Request JSON is invalid.',
      },
    })
  }

  console.error(
    JSON.stringify({
      event: 'api_error',
      requestId: res.locals.requestId ?? null,
      errorName: error instanceof Error ? error.name : 'UnknownError',
    }),
  )
  return res.status(500).json({
    success: false,
    error: { message: 'An unexpected error occurred.' },
  })
}
