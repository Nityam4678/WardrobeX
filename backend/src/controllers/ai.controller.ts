import type { RequestHandler } from 'express'
import { analyzeClothingImage } from '../services/clothingRecognition.js'
import { AppError } from '../utils/AppError.js'
import { sendSuccess } from '../utils/apiResponse.js'
import { requireUserId } from '../middleware/authenticate.js'

export const analyzeClothing: RequestHandler = async (req, res) => {
  if (!req.file) throw new AppError(400, 'Choose a clothing image to analyze.')

  const analysis = await analyzeClothingImage(requireUserId(req), req.file)
  return sendSuccess(res, {
    analysisId: analysis.id,
    originalImageUrl: analysis.originalImageUrl,
    processedImageUrl: analysis.processedImageUrl,
    attributes: analysis.attributes,
  })
}
