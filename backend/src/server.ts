import mongoose from 'mongoose'
import { app } from './app.js'
import { env } from './config/env.js'
import { connectDatabase } from './config/database.js'
import { scheduleExpiredClothingAnalysisCleanup } from './services/clothingRecognition.js'

async function startServer() {
  await connectDatabase(env.MONGODB_URI)
  scheduleExpiredClothingAnalysisCleanup()
  const server = app.listen(env.PORT, () => {
    console.info(`WardrobeX API listening on http://localhost:${env.PORT}`)
  })

  for (const signal of ['SIGINT', 'SIGTERM'] as const) {
    process.once(signal, () => {
      server.close(() => {
        void mongoose.disconnect().catch((error: unknown) => {
          console.error('Unable to disconnect from MongoDB:', error)
          process.exitCode = 1
        })
      })
    })
  }
}

startServer().catch((error: unknown) => {
  console.error('Unable to start WardrobeX API:', error)
  process.exitCode = 1
})
