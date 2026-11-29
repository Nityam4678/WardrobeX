import { Types } from 'mongoose'
import { ClothingItem, type ClothingItemRecord } from '../models/ClothingItem.js'
import { CustomOutfit } from '../models/CustomOutfit.js'
import { OutfitRecommendation } from '../models/OutfitRecommendation.js'
import { OutfitWearEvent } from '../models/OutfitWearEvent.js'

export interface ItemUsageCount {
  itemId: string
  wearCount: number
  lastWornAt: Date | null
}

export interface AnalyticsWardrobeItem {
  id: string
  name: string
  category: ClothingItemRecord['category']
  imageUrl: string
  primaryColor: string
}

interface UsageAggregateRow {
  _id: Types.ObjectId
  wearCount: number
  lastWornAt: Date
}

const forgottenAfterDays = 90
const historyLimit = 25

function legacyRecommendationsPipeline(userId: string) {
  const userObjectId = new Types.ObjectId(userId)
  return [
    { $match: { userId: userObjectId, wornAt: { $ne: null } } },
    {
      $lookup: {
        from: OutfitWearEvent.collection.name,
        let: { recommendationId: '$_id' },
        pipeline: [
          {
            $match: {
              $expr: {
                $and: [
                  { $eq: ['$userId', userObjectId] },
                  { $eq: ['$outfitType', 'recommendation'] },
                  { $eq: ['$outfitId', '$$recommendationId'] },
                ],
              },
            },
          },
          { $limit: 1 },
        ],
        as: 'wearEvents',
      },
    },
    { $match: { $expr: { $eq: [{ $size: '$wearEvents' }, 0] } } },
  ]
}

function aggregateUsageRows(rows: UsageAggregateRow[]): ItemUsageCount[] {
  return rows.map((row) => ({
    itemId: row._id.toString(),
    wearCount: row.wearCount,
    lastWornAt: row.lastWornAt,
  }))
}

export function mergeItemUsage(
  current: ItemUsageCount[],
  legacy: ItemUsageCount[],
): ItemUsageCount[] {
  const merged = new Map(current.map((entry) => [entry.itemId, { ...entry }]))
  for (const entry of legacy) {
    const existing = merged.get(entry.itemId)
    if (!existing) {
      merged.set(entry.itemId, { ...entry })
      continue
    }
    existing.wearCount += entry.wearCount
    if (
      entry.lastWornAt &&
      (!existing.lastWornAt || entry.lastWornAt > existing.lastWornAt)
    ) {
      existing.lastWornAt = entry.lastWornAt
    }
  }
  return [...merged.values()]
}

export function calculateWardrobeUtilization(
  totalItems: number,
  usage: ItemUsageCount[],
  currentItemIds: readonly string[] = usage.map((entry) => entry.itemId),
): number {
  if (totalItems <= 0) return 0
  const currentIds = new Set(currentItemIds)
  const usedItems = new Set(
    usage
      .filter((entry) => entry.wearCount > 0 && currentIds.has(entry.itemId))
      .map((entry) => entry.itemId),
  )
  return Math.round((usedItems.size / totalItems) * 100)
}

export async function getUsageSnapshot(userId: string) {
  const legacyPipeline = legacyRecommendationsPipeline(userId)
  const [wardrobeItems, usage, eventCount, legacyCounts] = await Promise.all([
    ClothingItem.find({ userId }).select('name category imageUrl primaryColor').lean(),
    getItemUsageCounts(userId),
    OutfitWearEvent.countDocuments({ userId }),
    OutfitRecommendation.aggregate<{ total: number }>([
      ...legacyPipeline,
      { $count: 'total' },
    ]),
  ])

  const usageById = new Map(usage.map((entry) => [entry.itemId, entry]))
  const items = wardrobeItems.map((item) => {
    const itemUsage = usageById.get(item._id.toString())
    return {
      id: item._id.toString(),
      name: item.name,
      category: item.category,
      imageUrl: item.imageUrl,
      primaryColor: item.primaryColor,
      wearCount: itemUsage?.wearCount ?? 0,
      lastWornAt: itemUsage?.lastWornAt?.toISOString() ?? null,
    }
  })

  const eventHistory = await OutfitWearEvent.find({ userId })
    .sort({ wornAt: -1 })
    .limit(historyLimit)
    .lean()
  const legacyHistory = await OutfitRecommendation.aggregate<{
    _id: Types.ObjectId
    occasion: string
    wornAt: Date
    items: Array<{ itemId: Types.ObjectId }>
  }>([
    ...legacyPipeline,
    { $sort: { wornAt: -1 } },
    { $limit: historyLimit },
    { $project: { occasion: 1, wornAt: 1, items: 1 } },
  ])
  const recentHistory = [
    ...eventHistory.map((event) => ({
      id: event._id.toString(),
      name: event.outfitName,
      source: event.outfitType,
      occasion: event.occasion,
      wornAt: event.wornAt.toISOString(),
      itemCount: event.itemIds.length,
    })),
    ...legacyHistory.map((recommendation) => ({
      id: `legacy-${recommendation._id.toString()}`,
      name: `${recommendation.occasion} outfit`,
      source: 'recommendation' as const,
      occasion: recommendation.occasion,
      wornAt: recommendation.wornAt.toISOString(),
      itemCount: recommendation.items.length,
    })),
  ]
    .sort((first, second) => second.wornAt.localeCompare(first.wornAt))
    .slice(0, historyLimit)

  return {
    items,
    usage,
    recentHistory,
    totalWearEvents: eventCount + (legacyCounts[0]?.total ?? 0),
    wardrobeUtilizationPercent: calculateWardrobeUtilization(
      items.length,
      usage,
      items.map((item) => item.id),
    ),
  }
}

export async function getItemUsageCounts(userId: string): Promise<ItemUsageCount[]> {
  const userObjectId = new Types.ObjectId(userId)
  const legacyPipeline = legacyRecommendationsPipeline(userId)
  const [eventUsageRows, legacyUsageRows] = await Promise.all([
    OutfitWearEvent.aggregate<UsageAggregateRow>([
      { $match: { userId: userObjectId } },
      { $unwind: '$itemIds' },
      {
        $group: {
          _id: '$itemIds',
          wearCount: { $sum: 1 },
          lastWornAt: { $max: '$wornAt' },
        },
      },
    ]),
    OutfitRecommendation.aggregate<UsageAggregateRow>([
      ...legacyPipeline,
      { $unwind: '$items' },
      {
        $group: {
          _id: '$items.itemId',
          wearCount: { $sum: 1 },
          lastWornAt: { $max: '$wornAt' },
        },
      },
    ]),
  ])
  return mergeItemUsage(
    aggregateUsageRows(eventUsageRows),
    aggregateUsageRows(legacyUsageRows),
  )
}

export async function getWardrobeDistribution(userId: string) {
  const userObjectId = new Types.ObjectId(userId)
  const [categoryDistribution, colorDistribution] = await Promise.all([
    ClothingItem.aggregate<{ category: string; count: number }>([
      { $match: { userId: userObjectId } },
      { $group: { _id: '$category', count: { $sum: 1 } } },
      { $project: { _id: 0, category: '$_id', count: 1 } },
      { $sort: { count: -1, category: 1 } },
    ]),
    ClothingItem.aggregate<{ color: string; count: number }>([
      { $match: { userId: userObjectId } },
      {
        $project: {
          colors: {
            $concatArrays: [['$primaryColor'], { $ifNull: ['$secondaryColors', []] }],
          },
        },
      },
      { $unwind: '$colors' },
      { $match: { colors: { $type: 'string', $ne: '' } } },
      {
        $group: {
          _id: { $toLower: { $trim: { input: '$colors' } } },
          color: { $first: { $trim: { input: '$colors' } } },
          count: { $sum: 1 },
        },
      },
      { $project: { _id: 0, color: 1, count: 1 } },
      { $sort: { count: -1, color: 1 } },
    ]),
  ])

  return { categoryDistribution, colorDistribution }
}

export async function getFavoriteCounts(userId: string) {
  const [customOutfits, recommendations] = await Promise.all([
    CustomOutfit.countDocuments({ userId, isFavorite: true }),
    OutfitRecommendation.countDocuments({ userId, isFavorite: true }),
  ])
  return customOutfits + recommendations
}

export async function getAnalyticsItemLists(userId: string) {
  const snapshot = await getUsageSnapshot(userId)
  const byUsageAscending = [...snapshot.items].sort(
    (first, second) =>
      first.wearCount - second.wearCount ||
      (first.lastWornAt ?? '').localeCompare(second.lastWornAt ?? '') ||
      first.name.localeCompare(second.name),
  )
  const byUsageDescending = [...snapshot.items]
    .filter((item) => item.wearCount > 0)
    .sort(
      (first, second) =>
        second.wearCount - first.wearCount ||
        (second.lastWornAt ?? '').localeCompare(first.lastWornAt ?? '') ||
        first.name.localeCompare(second.name),
    )
  const forgottenCutoff = Date.now() - forgottenAfterDays * 24 * 60 * 60 * 1000
  const forgottenItems = snapshot.items
    .filter(
      (item) =>
        item.wearCount === 0 ||
        (item.lastWornAt !== null &&
          new Date(item.lastWornAt).getTime() <= forgottenCutoff),
    )
    .sort(
      (first, second) =>
        Number(first.wearCount > 0) - Number(second.wearCount > 0) ||
        (first.lastWornAt ?? '').localeCompare(second.lastWornAt ?? '') ||
        first.name.localeCompare(second.name),
    )

  return {
    mostUsedItems: byUsageDescending.slice(0, 5),
    leastUsedItems: byUsageAscending.slice(0, 5),
    forgottenItems: forgottenItems.slice(0, 5),
    forgottenAfterDays,
    recentHistory: snapshot.recentHistory,
    totalWearEvents: snapshot.totalWearEvents,
    wardrobeUtilizationPercent: snapshot.wardrobeUtilizationPercent,
  }
}
