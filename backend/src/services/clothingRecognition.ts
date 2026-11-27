import { createHash } from 'node:crypto'
import type { Express } from 'express'
import mongoose from 'mongoose'
import { cloudinaryConfigured, env } from '../config/env.js'
import {
  ClothingAnalysis,
  type ClothingAnalysisDocument,
} from '../models/ClothingAnalysis.js'
import {
  deleteClothingImage,
  uploadClothingImage,
  uploadTransparentClothingImage,
  type StoredClothingImage,
} from './cloudinary.js'
import { removeClothingBackground } from './backgroundRemoval.js'
import { identifyClothing } from './clothingVision.js'
import { AppError } from '../utils/AppError.js'

const ANALYSIS_TTL_MS = 24 * 60 * 60 * 1000
const inFlightAnalyses = new Map<string, Promise<ClothingAnalysisDocument>>()

function isDuplicateKeyError(error: unknown): boolean {
  return (
    typeof error === 'object' && error !== null && 'code' in error && error.code === 11000
  )
}

function ensureProvidersConfigured(): void {
  const missing: string[] = []
  if (!cloudinaryConfigured) missing.push('Cloudinary')
  if (!env.REMOVEBG_API_KEY) missing.push('REMOVEBG_API_KEY')
  if (!env.GEMINI_API_KEY) missing.push('GEMINI_API_KEY')
  if (missing.length > 0) {
    throw new AppError(
      503,
      `Clothing recognition is unavailable. Configure: ${missing.join(', ')}.`,
    )
  }
}

async function cleanUpImages(images: Array<StoredClothingImage | undefined>) {
  const ids = images.map((image) => image?.publicId).filter((id): id is string => !!id)
  const results = await Promise.allSettled(ids.map((id) => deleteClothingImage(id)))
  for (const result of results) {
    if (result.status === 'rejected') {
      console.error(
        'Unable to clean up an incomplete clothing analysis image.',
        result.reason,
      )
    }
  }
}

async function removeExpiredAnalysis(analysis: ClothingAnalysisDocument): Promise<void> {
  await Promise.all([
    deleteClothingImage(analysis.originalImagePublicId),
    deleteClothingImage(analysis.processedImagePublicId),
  ])
  await analysis.deleteOne()
}

export async function purgeExpiredClothingAnalyses(): Promise<void> {
  const expiredAnalyses = await ClothingAnalysis.find({
    expiresAt: { $lte: new Date() },
    savedItemId: null,
  }).limit(25)

  for (const analysis of expiredAnalyses) {
    try {
      await removeExpiredAnalysis(analysis)
    } catch (error) {
      console.error('Unable to purge an expired clothing analysis.', error)
    }
  }
}

export function scheduleExpiredClothingAnalysisCleanup(): void {
  const timer = setInterval(
    () => {
      void purgeExpiredClothingAnalyses().catch((error: unknown) => {
        console.error('Unable to clean up expired clothing analyses.', error)
      })
    },
    15 * 60 * 1000,
  )
  timer.unref()
}

async function findCachedAnalysis(
  userId: string,
  imageHash: string,
): Promise<ClothingAnalysisDocument | null> {
  return ClothingAnalysis.findOne({
    userId,
    imageHash,
    expiresAt: { $gt: new Date() },
  })
}

async function processImage(
  userId: string,
  imageHash: string,
  imageBuffer: Buffer,
): Promise<ClothingAnalysisDocument> {
  let originalImage: StoredClothingImage | undefined
  let transparentImage: StoredClothingImage | undefined

  try {
    originalImage = await uploadClothingImage(imageBuffer)
    const transparentPng = await removeClothingBackground(originalImage.originalImageUrl)
    transparentImage = await uploadTransparentClothingImage(transparentPng)
    const attributes = await identifyClothing(transparentPng)

    return await ClothingAnalysis.create({
      userId: new mongoose.Types.ObjectId(userId),
      imageHash,
      originalImageUrl: originalImage.originalImageUrl,
      originalImagePublicId: originalImage.publicId,
      processedImageUrl: transparentImage.imageUrl,
      processedImagePublicId: transparentImage.publicId,
      attributes,
      expiresAt: new Date(Date.now() + ANALYSIS_TTL_MS),
      savedItemId: null,
    })
  } catch (error) {
    await cleanUpImages([originalImage, transparentImage])
    if (isDuplicateKeyError(error)) {
      const cachedAnalysis = await findCachedAnalysis(userId, imageHash)
      if (cachedAnalysis) return cachedAnalysis
    }
    throw error
  }
}

export async function analyzeClothingImage(
  userId: string,
  file: Express.Multer.File,
): Promise<ClothingAnalysisDocument> {
  if (!file.buffer.length) throw new AppError(400, 'The uploaded image is empty.')
  const imageHash = createHash('sha256').update(file.buffer).digest('hex')
  const cacheKey = `${userId}:${imageHash}`

  const cachedAnalysis = await findCachedAnalysis(userId, imageHash)
  if (cachedAnalysis) return cachedAnalysis

  const expiredAnalysis = await ClothingAnalysis.findOne({
    userId,
    imageHash,
    expiresAt: { $lte: new Date() },
  })
  if (expiredAnalysis) await removeExpiredAnalysis(expiredAnalysis)
  ensureProvidersConfigured()

  const pendingAnalysis = inFlightAnalyses.get(cacheKey)
  if (pendingAnalysis) return pendingAnalysis

  const processing = processImage(userId, imageHash, file.buffer).finally(() => {
    inFlightAnalyses.delete(cacheKey)
  })
  inFlightAnalyses.set(cacheKey, processing)
  return processing
}
