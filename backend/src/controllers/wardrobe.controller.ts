import mongoose from 'mongoose'
import type { Request, RequestHandler } from 'express'
import { ClothingItem, type ClothingItemDocument } from '../models/ClothingItem.js'
import { ClothingAnalysis } from '../models/ClothingAnalysis.js'
import { requireUserId } from '../middleware/authenticate.js'
import { deleteClothingImage } from '../services/cloudinary.js'
import { AppError } from '../utils/AppError.js'
import { sendSuccess } from '../utils/apiResponse.js'
import { validateBody } from '../utils/validateBody.js'
import {
  clothingItemUpdateSchema,
  saveAnalyzedClothingSchema,
  wardrobeQuerySchema,
} from '../validators/wardrobe.validators.js'

const SAVED_ANALYSIS_EXPIRY = new Date('9999-12-31T23:59:59.999Z')

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function getOwnedItemQuery(req: Request) {
  const id = req.params.id
  if (typeof id !== 'string' || !mongoose.isValidObjectId(id)) {
    throw new AppError(404, 'Clothing item was not found.')
  }
  return { _id: id, userId: requireUserId(req) }
}

function toPublicItem(item: ClothingItemDocument) {
  if (!item.createdAt || !item.updatedAt) {
    throw new Error('Persisted clothing item is missing timestamps.')
  }
  return {
    id: item.id,
    name: item.name,
    category: item.category,
    subCategory: item.subCategory,
    imageUrl: item.imageUrl,
    originalImageUrl: item.originalImageUrl,
    primaryColor: item.primaryColor,
    secondaryColors: item.secondaryColors,
    fabric: item.fabric,
    pattern: item.pattern,
    season: item.season,
    suitableSeasons: item.suitableSeasons,
    formality: item.formality,
    formalityScore: item.formalityScore,
    style: item.style,
    suitableOccasions: item.suitableOccasions,
    description: item.description,
    tags: item.tags,
    createdAt: item.createdAt.toISOString(),
    updatedAt: item.updatedAt.toISOString(),
  }
}

export const saveAnalyzedClothingItem: RequestHandler = async (req, res) => {
  const input = validateBody(saveAnalyzedClothingSchema, req.body)
  const userId = requireUserId(req)
  const analysis = await ClothingAnalysis.findOne({
    _id: input.analysisId,
    userId,
    expiresAt: { $gt: new Date() },
  })
  if (!analysis) {
    throw new AppError(404, 'This clothing analysis expired. Upload the image again.')
  }

  const existingAnalysisItem = await ClothingItem.findOne({
    userId,
    sourceAnalysisId: analysis._id,
  })
  if (existingAnalysisItem) {
    if (input.itemId && existingAnalysisItem.id !== input.itemId) {
      throw new AppError(409, 'This image analysis has already been saved.')
    }
    if (input.itemId) {
      Object.assign(existingAnalysisItem, input.data)
      await existingAnalysisItem.save()
    }
    if (!analysis.savedItemId) {
      analysis.savedItemId = existingAnalysisItem._id
      analysis.expiresAt = SAVED_ANALYSIS_EXPIRY
      await analysis.save()
    }
    return sendSuccess(res, toPublicItem(existingAnalysisItem))
  }

  if (analysis.savedItemId) {
    const savedItem = await ClothingItem.findOne({
      _id: analysis.savedItemId,
      userId,
    })
    if (savedItem) {
      if (input.itemId && savedItem.id !== input.itemId) {
        throw new AppError(409, 'This image analysis has already been saved.')
      }
      if (input.itemId) {
        Object.assign(savedItem, input.data)
        await savedItem.save()
      }
      return sendSuccess(res, toPublicItem(savedItem))
    }
    analysis.savedItemId = null
  }

  const imageFields = {
    imageUrl: analysis.processedImageUrl,
    originalImageUrl: analysis.originalImageUrl,
    imagePublicId: analysis.processedImagePublicId,
    originalImagePublicId: analysis.originalImagePublicId,
    sourceAnalysisId: analysis._id,
  }

  if (input.itemId) {
    const item = await ClothingItem.findOne({
      _id: input.itemId,
      userId,
    }).select('+imagePublicId +originalImagePublicId')
    if (!item) throw new AppError(404, 'Clothing item was not found.')

    const previousImageIds = [item.imagePublicId, item.originalImagePublicId].filter(
      (publicId): publicId is string => Boolean(publicId),
    )
    Object.assign(item, input.data, imageFields)
    await item.save()
    analysis.savedItemId = item._id
    analysis.expiresAt = SAVED_ANALYSIS_EXPIRY
    await analysis.save()
    await ClothingAnalysis.deleteMany({
      userId,
      savedItemId: item._id,
      _id: { $ne: analysis._id },
    })
    await Promise.all(previousImageIds.map((publicId) => deleteClothingImage(publicId)))
    return sendSuccess(res, toPublicItem(item))
  }

  const item = await ClothingItem.create({
    ...input.data,
    ...imageFields,
    userId,
  })
  analysis.savedItemId = item._id
  analysis.expiresAt = SAVED_ANALYSIS_EXPIRY
  await analysis.save()
  return sendSuccess(res, toPublicItem(item), 201)
}

export const listClothingItems: RequestHandler = async (req, res) => {
  const query = validateBody(wardrobeQuerySchema, req.query)
  const userId = requireUserId(req)
  const filter: Record<string, unknown> = { userId }

  if (query.category) filter.category = query.category
  if (query.season) filter.season = query.season
  if (query.color) {
    const color = new RegExp(escapeRegex(query.color), 'i')
    filter.$or = [{ primaryColor: color }, { secondaryColors: color }]
  }
  if (query.occasion)
    filter.suitableOccasions = new RegExp(escapeRegex(query.occasion), 'i')
  if (query.search) {
    const search = new RegExp(escapeRegex(query.search), 'i')
    const searchFields = [
      { name: search },
      { category: search },
      { subCategory: search },
      { primaryColor: search },
      { secondaryColors: search },
      { fabric: search },
      { tags: search },
    ]
    filter.$and = [{ $or: searchFields }]
  }

  const sort = query.sort === 'category' ? 'category -createdAt' : '-createdAt'
  const [items, filteredTotal, total, categories] = await Promise.all([
    ClothingItem.find(filter)
      .sort(sort)
      .skip((query.page - 1) * query.limit)
      .limit(query.limit),
    ClothingItem.countDocuments(filter),
    ClothingItem.countDocuments({ userId }),
    ClothingItem.aggregate<{ _id: string; count: number }>([
      { $match: { userId: new mongoose.Types.ObjectId(userId) } },
      { $group: { _id: '$category', count: { $sum: 1 } } },
      { $sort: { count: -1, _id: 1 } },
    ]),
  ])

  return sendSuccess(res, {
    items: items.map(toPublicItem),
    pagination: {
      page: query.page,
      limit: query.limit,
      total: filteredTotal,
      pages: Math.ceil(filteredTotal / query.limit),
    },
    stats: { total, categories },
  })
}

export const getClothingItem: RequestHandler = async (req, res) => {
  const item = await ClothingItem.findOne(getOwnedItemQuery(req))
  if (!item) throw new AppError(404, 'Clothing item was not found.')
  return sendSuccess(res, toPublicItem(item))
}

export const updateClothingItem: RequestHandler = async (req, res) => {
  const input = validateBody(clothingItemUpdateSchema, req.body)
  if (Object.keys(input).length === 0) {
    throw new AppError(400, 'Provide at least one clothing detail to update.')
  }
  const query = getOwnedItemQuery(req)
  const item = await ClothingItem.findOne(query)
  if (!item) throw new AppError(404, 'Clothing item was not found.')

  Object.assign(item, input)
  await item.save()
  return sendSuccess(res, toPublicItem(item))
}

export const deleteClothingItem: RequestHandler = async (req, res) => {
  const query = getOwnedItemQuery(req)
  const item = await ClothingItem.findOne(query).select(
    '+imagePublicId +originalImagePublicId',
  )
  if (!item) throw new AppError(404, 'Clothing item was not found.')

  const imagePublicIds = [item.imagePublicId, item.originalImagePublicId].filter(
    (publicId): publicId is string => Boolean(publicId),
  )
  await Promise.all(imagePublicIds.map((publicId) => deleteClothingImage(publicId)))
  await ClothingAnalysis.deleteMany({
    userId: requireUserId(req),
    savedItemId: item._id,
  })
  await item.deleteOne()
  return res.status(204).end()
}
