import { Types } from 'mongoose'
import type { RequestHandler } from 'express'
import { amazonCreatorsConfigured } from '../config/env.js'
import { ClothingItem, type ClothingItemRecord } from '../models/ClothingItem.js'
import {
  ShoppingRecommendation,
  type ShoppingCatalogStatus,
  type ShoppingRecommendationDocument,
  type ShoppingSuggestionRecord,
} from '../models/ShoppingRecommendation.js'
import { requireUserId } from '../middleware/authenticate.js'
import {
  searchAmazonProducts,
  type AmazonCatalogProduct,
} from '../services/amazonCreators.js'
import { analyzeMissingPieces } from '../services/missingPieces.js'
import { AppError } from '../utils/AppError.js'
import { sendSuccess } from '../utils/apiResponse.js'
import { validateBody } from '../utils/validateBody.js'
import {
  missingItemsBodySchema,
  shoppingRecommendationsQuerySchema,
} from '../validators/shopping.validators.js'

const cacheDurationMs = 23 * 60 * 60 * 1000

function publicRecommendation(recommendation: ShoppingRecommendationDocument) {
  if (!recommendation.createdAt) {
    throw new Error('Persisted shopping recommendation is missing its creation time.')
  }
  return {
    id: recommendation.id,
    itemIds: recommendation.itemIds.map((id) => id.toString()),
    ...(recommendation.brand ? { brand: recommendation.brand } : {}),
    ...(recommendation.minPrice !== undefined
      ? { minPrice: recommendation.minPrice }
      : {}),
    ...(recommendation.maxPrice !== undefined
      ? { maxPrice: recommendation.maxPrice }
      : {}),
    catalogStatus: recommendation.catalogStatus,
    ...(recommendation.catalogMessage
      ? { catalogMessage: recommendation.catalogMessage }
      : {}),
    suggestions: recommendation.suggestions.map((suggestion) => ({
      slot: suggestion.slot,
      label: suggestion.label,
      searchTerms: suggestion.searchTerms,
      suggestedColor: suggestion.suggestedColor,
      suggestedStyle: suggestion.suggestedStyle,
      whyItMatches: suggestion.whyItMatches,
      closetAlternativeCount: suggestion.closetAlternativeCount,
      status: suggestion.status,
      products: suggestion.products.map((product) => ({
        id: product.id,
        name: product.name,
        brand: product.brand,
        imageUrl: product.imageUrl,
        productUrl: product.productUrl,
        price: product.price,
        availability: product.availability,
      })),
    })),
    createdAt: recommendation.createdAt.toISOString(),
    expiresAt: recommendation.expiresAt.toISOString(),
  }
}

function closetCountsByCategory(
  rows: Array<{ _id: ClothingItemRecord['category']; count: number }>,
): Partial<Record<ClothingItemRecord['category'], number>> {
  return Object.fromEntries(rows.map(({ _id, count }) => [_id, count]))
}

async function searchSuggestionProducts(
  suggestions: ReturnType<typeof analyzeMissingPieces>,
  filters: { brand?: string; minPrice?: number; maxPrice?: number },
) {
  const shoppingSuggestions = suggestions.filter(
    (suggestion) => suggestion.closetAlternativeCount === 0,
  )

  if (shoppingSuggestions.length === 0) {
    return {
      catalogStatus: 'not_needed' as const,
      suggestions: suggestions.map((suggestion) => ({
        ...suggestion,
        status: 'closet_alternative' as const,
        products: [],
      })),
    }
  }
  if (!amazonCreatorsConfigured) {
    const catalogMessage =
      'Amazon Creators API is not configured. Add eligible Amazon India Creators API credentials to the backend environment to see live products.'
    return {
      catalogStatus: 'not_configured' as const,
      catalogMessage,
      suggestions: suggestions.map((suggestion) => ({
        ...suggestion,
        status: suggestion.closetAlternativeCount
          ? ('closet_alternative' as const)
          : ('catalog_unavailable' as const),
        products: [],
      })),
    }
  }

  const productsBySlot = new Map<string, AmazonCatalogProduct[]>()
  await Promise.all(
    shoppingSuggestions.map(async (suggestion) => {
      const { products } = await searchAmazonProducts({
        keywords: suggestion.searchTerms,
        searchIndex: suggestion.searchIndex,
        ...filters,
      })
      productsBySlot.set(suggestion.slot, products)
    }),
  )

  const suggestionsWithProducts: ShoppingSuggestionRecord[] = suggestions.map(
    (suggestion) => {
      if (suggestion.closetAlternativeCount) {
        return { ...suggestion, status: 'closet_alternative', products: [] }
      }
      const products = productsBySlot.get(suggestion.slot) ?? []
      return {
        ...suggestion,
        status: products.length > 0 ? 'shopping' : 'no_results',
        products,
      }
    },
  )
  const hasProducts = suggestionsWithProducts.some(
    (suggestion) => suggestion.products.length > 0,
  )

  return {
    catalogStatus: hasProducts ? ('ready' as const) : ('no_results' as const),
    ...(hasProducts
      ? {}
      : {
          catalogMessage:
            'The live catalog returned no products with verified price, brand, image, and in-stock details for these searches.',
        }),
    suggestions: suggestionsWithProducts,
  }
}

export const findMissingItems: RequestHandler = async (req, res) => {
  const input = validateBody(missingItemsBodySchema, req.body)
  const userId = requireUserId(req)
  const itemObjectIds = input.itemIds.map((id) => new Types.ObjectId(id))
  const [selectedItems, categoryCounts] = await Promise.all([
    ClothingItem.find({ _id: { $in: itemObjectIds }, userId }).select(
      'name category primaryColor secondaryColors style',
    ),
    ClothingItem.aggregate<{ _id: ClothingItemRecord['category']; count: number }>([
      { $match: { userId: new Types.ObjectId(userId) } },
      { $group: { _id: '$category', count: { $sum: 1 } } },
    ]),
  ])
  if (selectedItems.length !== input.itemIds.length) {
    throw new AppError(422, 'Every selected piece must belong to your wardrobe.')
  }

  const suggestions = analyzeMissingPieces(
    selectedItems.map((item) => ({
      id: item.id,
      name: item.name,
      category: item.category,
      primaryColor: item.primaryColor,
      secondaryColors: item.secondaryColors,
      style: item.style,
    })),
    closetCountsByCategory(categoryCounts),
  )
  const catalogResult = await searchSuggestionProducts(suggestions, {
    ...(input.brand ? { brand: input.brand } : {}),
    ...(input.minPrice !== undefined ? { minPrice: input.minPrice } : {}),
    ...(input.maxPrice !== undefined ? { maxPrice: input.maxPrice } : {}),
  })
  const catalogStatus: ShoppingCatalogStatus = catalogResult.catalogStatus
  const expiresAt = new Date(Date.now() + cacheDurationMs)
  const recommendation = await ShoppingRecommendation.create({
    userId,
    itemIds: itemObjectIds,
    ...(input.brand ? { brand: input.brand } : {}),
    ...(input.minPrice !== undefined ? { minPrice: input.minPrice } : {}),
    ...(input.maxPrice !== undefined ? { maxPrice: input.maxPrice } : {}),
    catalogStatus,
    ...(catalogResult.catalogMessage
      ? { catalogMessage: catalogResult.catalogMessage }
      : {}),
    suggestions: catalogResult.suggestions,
    expiresAt,
  })

  return sendSuccess(res, publicRecommendation(recommendation), 201)
}

export const getShoppingRecommendations: RequestHandler = async (req, res) => {
  const { limit } = validateBody(shoppingRecommendationsQuerySchema, req.query)
  const recommendations = await ShoppingRecommendation.find({
    userId: requireUserId(req),
    expiresAt: { $gt: new Date() },
  })
    .sort({ createdAt: -1 })
    .limit(limit)

  return sendSuccess(res, {
    recommendations: recommendations.map(publicRecommendation),
  })
}
