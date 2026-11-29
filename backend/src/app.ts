import cors from 'cors'
import cookieParser from 'cookie-parser'
import rateLimit from 'express-rate-limit'
import express from 'express'
import helmet from 'helmet'
import compression from 'compression'
import { env } from './config/env.js'
import { errorHandler } from './middleware/errorHandler.js'
import { requestObservability } from './middleware/requestObservability.js'
import { authRouter } from './routes/auth.routes.js'
import { analyticsRouter } from './routes/analytics.routes.js'
import { aiRouter } from './routes/ai.routes.js'
import { healthRouter } from './routes/health.routes.js'
import { outfitsRouter } from './routes/outfits.routes.js'
import { shoppingRouter } from './routes/shopping.routes.js'
import { usersRouter } from './routes/users.routes.js'
import { wardrobeRouter } from './routes/wardrobe.routes.js'
import { weatherRouter } from './routes/weather.routes.js'

export const app = express()

app.set('trust proxy', env.TRUST_PROXY_HOPS)
app.use(helmet())
app.use(compression())
app.use(cors({ origin: env.CLIENT_ORIGIN, credentials: true }))
app.use(requestObservability)
app.use((_req, res, next) => {
  res.setHeader('Cache-Control', 'private, no-store')
  next()
})
app.use(express.json({ limit: '1mb' }))
app.use(cookieParser())
app.use(
  '/api/auth',
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 30,
    standardHeaders: true,
    legacyHeaders: false,
  }),
)
app.use('/api/health', healthRouter)
app.use('/api/ai', aiRouter)
app.use('/api/auth', authRouter)
app.use('/api/users', usersRouter)
app.use('/api/wardrobe', wardrobeRouter)
app.use('/api/outfits', outfitsRouter)
app.use('/api/shopping', shoppingRouter)
app.use('/api/weather', weatherRouter)
app.use('/api/analytics', analyticsRouter)
app.use(errorHandler)
