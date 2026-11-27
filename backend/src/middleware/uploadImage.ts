import multer from 'multer'
import { AppError } from '../utils/AppError.js'

const allowedImageTypes = new Set(['image/avif', 'image/jpeg', 'image/png', 'image/webp'])

export const uploadClothingImage = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, callback) => {
    if (!allowedImageTypes.has(file.mimetype)) {
      callback(new AppError(400, 'Upload a JPEG, PNG, WebP, or AVIF image.'))
      return
    }
    callback(null, true)
  },
})
