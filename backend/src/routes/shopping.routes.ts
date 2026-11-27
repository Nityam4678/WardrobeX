import rateLimit from 'express-rate-limit'
import { Router } from 'express'
import {
  findMissingItems,
  getShoppingRecommendations,
} from '../controllers/shopping.controller.js'
import { authenticate } from '../middleware/authenticate.js'

export const shoppingRouter = Router()

shoppingRouter.use(
  authenticate,
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 60,
    standardHeaders: true,
    legacyHeaders: false,
  }),
)
shoppingRouter.post(
  '/missing-items',
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 6,
    standardHeaders: true,
    legacyHeaders: false,
  }),
  findMissingItems,
)
shoppingRouter.get('/recommendations', getShoppingRecommendations)
