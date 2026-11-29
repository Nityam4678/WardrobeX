import mongoose, { Types } from 'mongoose'
import type { Request, RequestHandler } from 'express'
import {
  ClothingItem,
  type ClothingItemDocument,
  type ClothingItemRecord,
} from '../models/ClothingItem.js'
import {
  CustomOutfit,
  customOutfitSlotNames,
  type CustomOutfitDocument,
  type CustomOutfitSlotName,
  type CustomOutfitSlots,
} from '../models/CustomOutfit.js'
import { OutfitWearEvent } from '../models/OutfitWearEvent.js'
import { requireUserId } from '../middleware/authenticate.js'
import { calculateCustomOutfitScore } from '../services/customOutfitScore.js'
import { AppError } from '../utils/AppError.js'
import { sendSuccess } from '../utils/apiResponse.js'
import { validateBody } from '../utils/validateBody.js'
import {
  customOutfitWearBodySchema,
  favoriteOutfitBodySchema,
} from '../validators/analytics.validators.js'
import {
  customOutfitBodySchema,
  customOutfitParamsSchema,
  type CustomOutfitItemIds,
} from '../validators/custom-outfit.validators.js'

const slotCategories: Record<
  CustomOutfitSlotName,
  ReadonlySet<ClothingItemRecord['category']>
> = {
  top: new Set(['Shirts', 'T-shirts', 'Hoodies', 'Sweaters', 'Ethnic wear', 'Dresses']),
  bottom: new Set(['Trousers', 'Jeans', 'Ethnic wear']),
  outerwear: new Set(['Jackets', 'Hoodies', 'Sweaters']),
  footwear: new Set(['Shoes', 'Sneakers']),
  accessories: new Set(['Accessories']),
}

function getOwnedOutfitQuery(req: Request) {
  const { id } = validateBody(customOutfitParamsSchema, req.params)
  return { _id: new mongoose.Types.ObjectId(id), userId: requireUserId(req) }
}

function toObjectIdSlots(itemIds: CustomOutfitItemIds): CustomOutfitSlots {
  return {
    top: itemIds.top ? new Types.ObjectId(itemIds.top) : null,
    bottom: itemIds.bottom ? new Types.ObjectId(itemIds.bottom) : null,
    outerwear: itemIds.outerwear ? new Types.ObjectId(itemIds.outerwear) : null,
    footwear: itemIds.footwear ? new Types.ObjectId(itemIds.footwear) : null,
    accessories: itemIds.accessories ? new Types.ObjectId(itemIds.accessories) : null,
  }
}

async function getOwnedSlotItems(
  userId: string,
  itemIds: CustomOutfitItemIds,
): Promise<Map<string, ClothingItemDocument>> {
  const references = customOutfitSlotNames.flatMap((slot) => {
    const id = itemIds[slot]
    return id ? [{ slot, id }] : []
  })
  const items = await ClothingItem.find({
    _id: { $in: references.map(({ id }) => new Types.ObjectId(id)) },
    userId,
  }).select('name category imageUrl primaryColor secondaryColors formalityScore')

  if (items.length !== references.length) {
    throw new AppError(422, 'Every outfit piece must belong to your wardrobe.')
  }

  const itemById = new Map(items.map((item) => [item.id, item]))
  const hasInvalidSlot = references.some(({ slot, id }) => {
    const item = itemById.get(id)
    return !item || !slotCategories[slot].has(item.category)
  })
  if (hasInvalidSlot) {
    throw new AppError(
      422,
      'One or more wardrobe pieces do not match their outfit slots.',
    )
  }
  return itemById
}

function getScoreSlots(
  itemIds: CustomOutfitItemIds,
  itemById: Map<string, ClothingItemDocument>,
) {
  const getItem = (id: string | null) => (id ? (itemById.get(id) ?? null) : null)
  return {
    top: getItem(itemIds.top),
    bottom: getItem(itemIds.bottom),
    outerwear: getItem(itemIds.outerwear),
    footwear: getItem(itemIds.footwear),
    accessories: getItem(itemIds.accessories),
  }
}

function toPublicCustomOutfit(
  outfit: CustomOutfitDocument,
  itemById: Map<string, ClothingItemDocument>,
) {
  if (!outfit.createdAt || !outfit.updatedAt) {
    throw new Error('Persisted custom outfit is missing timestamps.')
  }
  const getItemForSlot = (slot: CustomOutfitSlotName) => {
    const itemId = outfit.slots[slot]?.toString()
    return itemId ? (itemById.get(itemId) ?? null) : null
  }

  return {
    id: outfit.id,
    name: outfit.name,
    score: calculateCustomOutfitScore({
      top: getItemForSlot('top'),
      bottom: getItemForSlot('bottom'),
      outerwear: getItemForSlot('outerwear'),
      footwear: getItemForSlot('footwear'),
      accessories: getItemForSlot('accessories'),
    }),
    isFavorite: outfit.isFavorite,
    slots: Object.fromEntries(
      customOutfitSlotNames.map((slot) => {
        const item = getItemForSlot(slot)
        return [
          slot,
          item
            ? {
                id: item.id,
                name: item.name,
                category: item.category,
                imageUrl: item.imageUrl,
                primaryColor: item.primaryColor,
                formalityScore: item.formalityScore,
              }
            : null,
        ]
      }),
    ),
    createdAt: outfit.createdAt.toISOString(),
    updatedAt: outfit.updatedAt.toISOString(),
  }
}

async function getItemMapForOutfits(userId: string, outfits: CustomOutfitDocument[]) {
  const itemIds = outfits.flatMap((outfit) =>
    customOutfitSlotNames.flatMap((slot) =>
      outfit.slots[slot] ? [outfit.slots[slot]] : [],
    ),
  )
  const items = await ClothingItem.find({ _id: { $in: itemIds }, userId }).select(
    'name category imageUrl primaryColor secondaryColors formalityScore',
  )
  return new Map(items.map((item) => [item.id, item]))
}

export const createCustomOutfit: RequestHandler = async (req, res) => {
  const input = validateBody(customOutfitBodySchema, req.body)
  const userId = requireUserId(req)
  const itemById = await getOwnedSlotItems(userId, input.slots)
  const score = calculateCustomOutfitScore(getScoreSlots(input.slots, itemById))
  const outfit = await CustomOutfit.create({
    userId,
    name: input.name,
    slots: toObjectIdSlots(input.slots),
    score,
  })
  return sendSuccess(res, toPublicCustomOutfit(outfit, itemById), 201)
}

export const listCustomOutfits: RequestHandler = async (req, res) => {
  const userId = requireUserId(req)
  const outfits = await CustomOutfit.find({ userId }).sort({ updatedAt: -1 })
  const itemById = await getItemMapForOutfits(userId, outfits)
  return sendSuccess(res, {
    outfits: outfits.map((outfit) => toPublicCustomOutfit(outfit, itemById)),
  })
}

export const getCustomOutfit: RequestHandler = async (req, res) => {
  const query = getOwnedOutfitQuery(req)
  const outfit = await CustomOutfit.findOne(query)
  if (!outfit) throw new AppError(404, 'Saved outfit was not found.')
  const itemById = await getItemMapForOutfits(requireUserId(req), [outfit])
  return sendSuccess(res, toPublicCustomOutfit(outfit, itemById))
}

export const updateCustomOutfit: RequestHandler = async (req, res) => {
  const query = getOwnedOutfitQuery(req)
  const input = validateBody(customOutfitBodySchema, req.body)
  const outfit = await CustomOutfit.findOne(query)
  if (!outfit) throw new AppError(404, 'Saved outfit was not found.')

  const userId = requireUserId(req)
  const itemById = await getOwnedSlotItems(userId, input.slots)
  outfit.name = input.name
  outfit.slots = toObjectIdSlots(input.slots)
  outfit.score = calculateCustomOutfitScore(getScoreSlots(input.slots, itemById))
  await outfit.save()
  return sendSuccess(res, toPublicCustomOutfit(outfit, itemById))
}

export const deleteCustomOutfit: RequestHandler = async (req, res) => {
  const outfit = await CustomOutfit.findOneAndDelete(getOwnedOutfitQuery(req))
  if (!outfit) throw new AppError(404, 'Saved outfit was not found.')
  return res.status(204).end()
}

export const setCustomOutfitFavorite: RequestHandler = async (req, res) => {
  const query = getOwnedOutfitQuery(req)
  const { favorite } = validateBody(favoriteOutfitBodySchema, req.body)
  const outfit = await CustomOutfit.findOneAndUpdate(
    query,
    { $set: { isFavorite: favorite } },
    { new: true, runValidators: true },
  )
  if (!outfit) throw new AppError(404, 'Saved outfit was not found.')
  return sendSuccess(res, { id: outfit.id, isFavorite: outfit.isFavorite })
}

export const recordCustomOutfitWorn: RequestHandler = async (req, res) => {
  const query = getOwnedOutfitQuery(req)
  const input = validateBody(customOutfitWearBodySchema, req.body)
  const outfit = await CustomOutfit.findOne(query)
  if (!outfit) throw new AppError(404, 'Saved outfit was not found.')

  const wornAt = input.wornAt ? new Date(input.wornAt) : new Date()
  const itemIds = customOutfitSlotNames.flatMap((slot) => {
    const itemId = outfit.slots[slot]
    return itemId ? [itemId] : []
  })
  const event = await OutfitWearEvent.create({
    userId: outfit.userId,
    outfitType: 'custom',
    outfitId: outfit._id,
    outfitName: outfit.name,
    itemIds,
    occasion: input.occasion,
    wornAt,
  })
  return sendSuccess(
    res,
    {
      id: outfit.id,
      wornAt: wornAt.toISOString(),
      occasion: input.occasion,
      eventId: event.id,
    },
    201,
  )
}
