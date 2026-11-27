import rateLimit from 'express-rate-limit'
import { Router } from 'express'
import {
  getCurrentWeatherController,
  getWeatherForecastController,
} from '../controllers/weather.controller.js'
import { authenticate } from '../middleware/authenticate.js'

export const weatherRouter = Router()

weatherRouter.use(
  authenticate,
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 60,
    standardHeaders: true,
    legacyHeaders: false,
  }),
)
weatherRouter.get('/current', getCurrentWeatherController)
weatherRouter.get('/forecast', getWeatherForecastController)
