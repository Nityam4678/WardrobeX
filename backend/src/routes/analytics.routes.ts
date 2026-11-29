import { Router } from 'express'
import {
  getAnalyticsOverview,
  getAnalyticsUsage,
  getAnalyticsWardrobe,
} from '../controllers/analytics.controller.js'
import { authenticate } from '../middleware/authenticate.js'

export const analyticsRouter = Router()

analyticsRouter.use(authenticate)
analyticsRouter.get('/overview', getAnalyticsOverview)
analyticsRouter.get('/wardrobe', getAnalyticsWardrobe)
analyticsRouter.get('/usage', getAnalyticsUsage)
