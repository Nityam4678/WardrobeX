import rateLimit from 'express-rate-limit'
import { Router } from 'express'
import { analyzeClothing } from '../controllers/ai.controller.js'
import { authenticate } from '../middleware/authenticate.js'
import { uploadClothingImage } from '../middleware/uploadImage.js'

export const aiRouter = Router()

aiRouter.use(authenticate)
aiRouter.post(
  '/analyze-clothing',
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: true,
    legacyHeaders: false,
  }),
  uploadClothingImage.single('image'),
  analyzeClothing,
)
