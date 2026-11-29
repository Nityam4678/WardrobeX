import type { RequestHandler } from 'express'
import { ClothingItem } from '../models/ClothingItem.js'
import { CustomOutfit } from '../models/CustomOutfit.js'
import { requireUserId } from '../middleware/authenticate.js'
import {
  getAnalyticsItemLists,
  getFavoriteCounts,
  getUsageSnapshot,
  getWardrobeDistribution,
} from '../services/analytics.js'
import { sendSuccess } from '../utils/apiResponse.js'

export const getAnalyticsOverview: RequestHandler = async (req, res) => {
  const userId = requireUserId(req)
  const [totalWardrobeItems, totalSavedOutfits, totalFavoriteOutfits, usage] =
    await Promise.all([
      ClothingItem.countDocuments({ userId }),
      CustomOutfit.countDocuments({ userId }),
      getFavoriteCounts(userId),
      getUsageSnapshot(userId),
    ])

  return sendSuccess(res, {
    totalWardrobeItems,
    totalSavedOutfits,
    totalFavoriteOutfits,
    totalWearEvents: usage.totalWearEvents,
    wardrobeUtilizationPercent: usage.wardrobeUtilizationPercent,
  })
}

export const getAnalyticsWardrobe: RequestHandler = async (req, res) => {
  const userId = requireUserId(req)
  const [totalItems, distribution, usage] = await Promise.all([
    ClothingItem.countDocuments({ userId }),
    getWardrobeDistribution(userId),
    getUsageSnapshot(userId),
  ])

  return sendSuccess(res, {
    totalItems,
    ...distribution,
    wardrobeUtilizationPercent: usage.wardrobeUtilizationPercent,
  })
}

export const getAnalyticsUsage: RequestHandler = async (req, res) => {
  return sendSuccess(res, await getAnalyticsItemLists(requireUserId(req)))
}
