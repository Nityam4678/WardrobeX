import mongoose from 'mongoose'
import type { Request, RequestHandler } from 'express'
import { ClothingItem, type ClothingItemDocument } from '../models/ClothingItem.js'
import { requireUserId } from '../middleware/authenticate.js'
import { deleteClothingImage, uploadClothingImage } from '../services/cloudinary.js'
import { AppError } from '../utils/AppError.js'
import { sendSuccess } from '../utils/apiResponse.js'
import { validateBody } from '../utils/validateBody.js'
import {
  clothingItemSchema,
  clothingItemUpdateSchema,
  wardrobeQuerySchema,
} from '../validators/wardrobe.validators.js'

function parseMultipartBody(body: unknown): unknown {
  if (typeof body !== 'object' || body === null || !('data' in body)) return body

  const data = body.data
  if (typeof data !== 'string') return data
  try {
    return JSON.parse(data) as unknown
  } catch {
    throw new AppError(400, 'Clothing details must contain valid JSON.')
  }
}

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
    formality: item.formality,
    suitableOccasions: item.suitableOccasions,
    tags: item.tags,
    createdAt: item.createdAt.toISOString(),
    updatedAt: item.updatedAt.toISOString(),
  }
}

export const createClothingItem: RequestHandler = async (req, res) => {
  if (!req.file) throw new AppError(400, 'Choose an image for this clothing item.')
  const input = validateBody(clothingItemSchema, parseMultipartBody(req.body))
  const image = await uploadClothingImage(req.file.buffer)
  const item = await ClothingItem.create({
    ...input,
    userId: requireUserId(req),
    imageUrl: image.imageUrl,
    originalImageUrl: image.originalImageUrl,
    imagePublicId: image.publicId,
  })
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
  const input = validateBody(clothingItemUpdateSchema, parseMultipartBody(req.body))
  const query = getOwnedItemQuery(req)
  const item = await ClothingItem.findOne(query).select('+imagePublicId')
  if (!item) throw new AppError(404, 'Clothing item was not found.')
  if (Object.keys(input).length === 0 && !req.file) {
    throw new AppError(400, 'Provide a clothing detail or replacement image to update.')
  }

  let uploadedImage: Awaited<ReturnType<typeof uploadClothingImage>> | undefined
  const previousImagePublicId = item.imagePublicId
  if (req.file) {
    uploadedImage = await uploadClothingImage(req.file.buffer)
    item.imageUrl = uploadedImage.imageUrl
    item.originalImageUrl = uploadedImage.originalImageUrl
    item.imagePublicId = uploadedImage.publicId
  }

  Object.assign(item, input)
  await item.save()

  if (uploadedImage) {
    await deleteClothingImage(previousImagePublicId)
  }

  return sendSuccess(res, toPublicItem(item))
}

export const deleteClothingItem: RequestHandler = async (req, res) => {
  const query = getOwnedItemQuery(req)
  const item = await ClothingItem.findOne(query).select('+imagePublicId')
  if (!item) throw new AppError(404, 'Clothing item was not found.')

  await deleteClothingImage(item.imagePublicId)
  await item.deleteOne()
  return res.status(204).end()
}
