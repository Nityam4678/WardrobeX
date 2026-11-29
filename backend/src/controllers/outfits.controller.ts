import mongoose from 'mongoose'
import type { RequestHandler } from 'express'
import { ClothingItem } from '../models/ClothingItem.js'
import { OutfitWearEvent } from '../models/OutfitWearEvent.js'
import {
  OutfitRecommendation,
  type OutfitRecommendationDocument,
} from '../models/OutfitRecommendation.js'
import { requireUserId } from '../middleware/authenticate.js'
import {
  generateOutfitRecommendations,
  type RecommendationGarment,
} from '../services/outfitRecommendations.js'
import { getItemUsageCounts } from '../services/analytics.js'
import { generateOutfitStyling } from '../services/outfitStyling.js'
import { AppError } from '../utils/AppError.js'
import { sendSuccess } from '../utils/apiResponse.js'
import { validateBody } from '../utils/validateBody.js'
import {
  favoriteOutfitBodySchema,
  recommendationWearBodySchema,
} from '../validators/analytics.validators.js'
import {
  markOutfitWornParamsSchema,
  outfitGenerationSchema,
  outfitRecommendationsQuerySchema,
} from '../validators/outfit.validators.js'

function toPublicRecommendation(recommendation: OutfitRecommendationDocument) {
  if (!recommendation.createdAt) {
    throw new Error('Persisted outfit recommendation is missing its creation timestamp.')
  }
  return {
    id: recommendation.id,
    occasion: recommendation.occasion,
    weather: recommendation.weather,
    preferences: {
      preferredColors: recommendation.preferences.preferredColors,
      preferredStyle: recommendation.preferences.preferredStyle,
      formality: recommendation.preferences.formality,
    },
    items: recommendation.items.map((item) => ({
      id: item.itemId.toString(),
      name: item.name,
      category: item.category,
      imageUrl: item.imageUrl,
      primaryColor: item.primaryColor,
      style: item.style,
      formalityScore: item.formalityScore,
    })),
    score: recommendation.score,
    colorHarmony: recommendation.colorHarmony,
    occasionSuitability: recommendation.occasionSuitability,
    weatherSuitability: recommendation.weatherSuitability,
    stylingTips: recommendation.stylingTips,
    stylingTipsSource: recommendation.stylingTipsSource,
    isFavorite: recommendation.isFavorite,
    wornAt: recommendation.wornAt?.toISOString() ?? null,
    createdAt: recommendation.createdAt.toISOString(),
  }
}

export const generateOutfits: RequestHandler = async (req, res) => {
  const input = validateBody(outfitGenerationSchema, req.body)
  const userId = requireUserId(req)
  const wardrobe = await ClothingItem.find({ userId }).select(
    'name category imageUrl primaryColor secondaryColors fabric season suitableSeasons formalityScore style suitableOccasions tags',
  )
  const ownedItemIds = new Set(wardrobe.map((item) => item.id))
  const missingFavorite = input.preferences.favoriteItemIds.some(
    (favoriteId) => !ownedItemIds.has(favoriteId),
  )
  if (missingFavorite) {
    throw new AppError(422, 'Favorite clothing selections must belong to your wardrobe.')
  }

  const [wearHistory, recentRecommendations] = await Promise.all([
    getItemUsageCounts(userId),
    OutfitRecommendation.find({ userId })
      .sort({ createdAt: -1 })
      .limit(30)
      .select('signature'),
  ])
  const wearStats = new Map(
    wearHistory.map((entry) => [
      entry.itemId,
      { count: entry.wearCount, lastWornAt: entry.lastWornAt },
    ]),
  )
  const garments: RecommendationGarment[] = wardrobe.map((item) => ({
    id: item.id,
    name: item.name,
    category: item.category,
    imageUrl: item.imageUrl,
    primaryColor: item.primaryColor,
    secondaryColors: item.secondaryColors,
    fabric: item.fabric,
    season: item.season,
    suitableSeasons: item.suitableSeasons,
    formalityScore: item.formalityScore,
    style: item.style,
    suitableOccasions: item.suitableOccasions,
    tags: item.tags,
  }))
  const recommendations = generateOutfitRecommendations(
    garments,
    input,
    wearStats,
    new Set(recentRecommendations.map((recommendation) => recommendation.signature)),
  )
  if (recommendations.length === 0) {
    throw new AppError(
      422,
      'There are not enough occasion- and weather-appropriate wardrobe pieces for an outfit yet.',
    )
  }

  const styling = await generateOutfitStyling(recommendations, input)
  const records = await OutfitRecommendation.insertMany(
    recommendations.map((recommendation) => {
      const stylingTips = styling.tipsBySignature.get(recommendation.signature)
      if (!stylingTips) {
        throw new AppError(502, 'The outfit styling service omitted styling tips.')
      }
      return {
        userId: new mongoose.Types.ObjectId(userId),
        occasion: input.occasion,
        weather: input.weather,
        preferences: {
          preferredColors: input.preferences.preferredColors,
          preferredStyle: input.preferences.preferredStyle,
          formality: input.preferences.formality,
          favoriteItemIds: input.preferences.favoriteItemIds.map(
            (favoriteId) => new mongoose.Types.ObjectId(favoriteId),
          ),
        },
        items: recommendation.items.map((item) => ({
          itemId: new mongoose.Types.ObjectId(item.id),
          name: item.name,
          category: item.category,
          imageUrl: item.imageUrl,
          primaryColor: item.primaryColor,
          style: item.style,
          formalityScore: item.formalityScore,
        })),
        signature: recommendation.signature,
        score: recommendation.score,
        colorHarmony: {
          type: recommendation.colorHarmony.type,
          explanation: recommendation.colorHarmony.explanation,
        },
        occasionSuitability: recommendation.occasionSuitability,
        weatherSuitability: recommendation.weatherSuitability,
        stylingTips,
        stylingTipsSource: styling.source,
        wornAt: null,
      }
    }),
  )

  return sendSuccess(res, { recommendations: records.map(toPublicRecommendation) }, 201)
}

export const getOutfitRecommendations: RequestHandler = async (req, res) => {
  const query = validateBody(outfitRecommendationsQuerySchema, req.query)
  const recommendations = await OutfitRecommendation.find({
    userId: requireUserId(req),
  })
    .sort({ createdAt: -1 })
    .limit(query.limit)
  return sendSuccess(res, {
    recommendations: recommendations.map(toPublicRecommendation),
  })
}

export const markOutfitWorn: RequestHandler = async (req, res) => {
  const { id } = validateBody(markOutfitWornParamsSchema, req.params)
  const input = validateBody(recommendationWearBodySchema, req.body ?? {})
  const recommendation = await OutfitRecommendation.findOne({
    _id: id,
    userId: requireUserId(req),
  })
  if (!recommendation) {
    throw new AppError(404, 'Outfit recommendation was not found.')
  }

  const wornAt = input.wornAt ? new Date(input.wornAt) : new Date()
  const occasion = input.occasion ?? recommendation.occasion
  const event = await OutfitWearEvent.create({
    userId: recommendation.userId,
    outfitType: 'recommendation',
    outfitId: recommendation._id,
    outfitName: `${occasion} outfit`,
    itemIds: recommendation.items.map((item) => item.itemId),
    occasion,
    wornAt,
  })
  recommendation.wornAt = wornAt
  await recommendation.save()
  return sendSuccess(res, {
    id: recommendation.id,
    wornAt: wornAt.toISOString(),
    occasion,
    eventId: event.id,
  })
}

export const setOutfitRecommendationFavorite: RequestHandler = async (req, res) => {
  const { id } = validateBody(markOutfitWornParamsSchema, req.params)
  const { favorite } = validateBody(favoriteOutfitBodySchema, req.body)
  const recommendation = await OutfitRecommendation.findOneAndUpdate(
    { _id: id, userId: requireUserId(req) },
    { $set: { isFavorite: favorite } },
    { new: true, runValidators: true },
  )
  if (!recommendation) throw new AppError(404, 'Outfit recommendation was not found.')
  return sendSuccess(res, {
    id: recommendation.id,
    isFavorite: recommendation.isFavorite,
  })
}
