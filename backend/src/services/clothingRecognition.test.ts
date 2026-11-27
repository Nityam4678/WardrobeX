// Runtime validation coverage for: recognition pipeline ordering and duplicate caching
import { randomUUID } from 'node:crypto'
import mongoose from 'mongoose'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  uploadOriginal: vi.fn(),
  uploadTransparent: vi.fn(),
  deleteImage: vi.fn(),
  removeBackground: vi.fn(),
  identifyClothing: vi.fn(),
}))

vi.mock('../config/env.js', () => ({
  cloudinaryConfigured: true,
  env: {
    GEMINI_API_KEY: 'test-gemini-key',
    GEMINI_MODEL: 'test-model',
    MONGODB_URI: 'mongodb://127.0.0.1:27017/wardrobex',
    REMOVEBG_API_KEY: 'test-remove-bg-key',
  },
}))
vi.mock('./cloudinary.js', () => ({
  deleteClothingImage: mocks.deleteImage,
  uploadClothingImage: mocks.uploadOriginal,
  uploadTransparentClothingImage: mocks.uploadTransparent,
}))
vi.mock('./backgroundRemoval.js', () => ({
  removeClothingBackground: mocks.removeBackground,
}))
vi.mock('./clothingVision.js', () => ({
  identifyClothing: mocks.identifyClothing,
}))

import { ClothingAnalysis } from '../models/ClothingAnalysis.js'
import { analyzeClothingImage } from './clothingRecognition.js'
import { clothingRecognitionSchema } from '../validators/clothingRecognition.validators.js'

const firstUserId = new mongoose.Types.ObjectId().toString()
const secondUserId = new mongoose.Types.ObjectId().toString()
const eventOrder: string[] = []
const attributes = {
  category: 'Shirts',
  subCategory: 'Button-up shirt',
  primaryColor: 'Blue',
  secondaryColors: [],
  fabric: null,
  fabricConfidence: 'low',
  pattern: 'Solid',
  style: 'Casual',
  formalityScore: 2,
  seasons: ['Spring'],
  occasions: ['Everyday'],
  description: 'Blue casual button-up shirt',
  confidence: 0.75,
  uncertainFields: ['fabric'],
}

describe('clothing recognition service', () => {
  beforeAll(async () => {
    await mongoose.connect('mongodb://127.0.0.1:27017/wardrobex', {
      serverSelectionTimeoutMS: 5000,
    })
    mocks.uploadOriginal.mockImplementation(async () => {
      eventOrder.push('original')
      return {
        imageUrl: 'https://images.example.test/original-optimized.png',
        originalImageUrl: 'https://images.example.test/original.png',
        publicId: `wardrobex/original/${randomUUID()}`,
      }
    })
    mocks.removeBackground.mockImplementation(async () => {
      eventOrder.push('background')
      return Buffer.from('transparent png')
    })
    mocks.uploadTransparent.mockImplementation(async () => {
      eventOrder.push('processed')
      return {
        imageUrl: 'https://images.example.test/transparent.webp',
        originalImageUrl: 'https://images.example.test/transparent.png',
        publicId: `wardrobex/processed/${randomUUID()}`,
      }
    })
    mocks.identifyClothing.mockImplementation(async () => {
      eventOrder.push('vision')
      return attributes
    })
    mocks.deleteImage.mockResolvedValue(undefined)
  })

  afterAll(async () => {
    await ClothingAnalysis.deleteMany({
      userId: { $in: [firstUserId, secondUserId] },
    })
    await mongoose.disconnect()
  })

  it('stores transparent AI results and reuses the same user-image analysis', async () => {
    const file = {
      buffer: Buffer.from('the same exact clothing image'),
      mimetype: 'image/png',
    } as Express.Multer.File

    const first = await analyzeClothingImage(firstUserId, file)
    const duplicate = await analyzeClothingImage(firstUserId, file)

    expect(first.id).toBe(duplicate.id)
    expect(first.attributes.fabric).toBeNull()
    expect(first.attributes.fabricConfidence).toBe('low')
    expect(first.processedImageUrl).toContain('transparent.webp')
    expect(eventOrder).toEqual(['original', 'background', 'processed', 'vision'])
    expect(mocks.uploadOriginal).toHaveBeenCalledOnce()
    expect(mocks.removeBackground).toHaveBeenCalledOnce()
    expect(mocks.uploadTransparent).toHaveBeenCalledOnce()
    expect(mocks.identifyClothing).toHaveBeenCalledOnce()

    await analyzeClothingImage(secondUserId, file)
    expect(mocks.uploadOriginal).toHaveBeenCalledTimes(2)
    expect(mocks.identifyClothing).toHaveBeenCalledTimes(2)
  })

  it('rejects uncertain or out-of-range AI attributes instead of trusting model output', () => {
    expect(clothingRecognitionSchema.safeParse(attributes).success).toBe(true)
    expect(
      clothingRecognitionSchema.safeParse({
        ...attributes,
        fabric: 'Cotton',
        fabricConfidence: 'high',
      }).success,
    ).toBe(false)
    expect(
      clothingRecognitionSchema.safeParse({
        ...attributes,
        formalityScore: 6,
      }).success,
    ).toBe(false)
  })
})
