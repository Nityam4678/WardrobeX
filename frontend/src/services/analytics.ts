import { api, type ApiResponse } from './api'

export interface AnalyticsOverview {
  totalWardrobeItems: number
  totalSavedOutfits: number
  totalFavoriteOutfits: number
  totalWearEvents: number
  wardrobeUtilizationPercent: number
}

export interface WardrobeAnalytics {
  totalItems: number
  categoryDistribution: Array<{ category: string; count: number }>
  colorDistribution: Array<{ color: string; count: number }>
  wardrobeUtilizationPercent: number
}

export interface AnalyticsItem {
  id: string
  name: string
  category: string
  imageUrl: string
  primaryColor: string
  wearCount: number
  lastWornAt: string | null
}

export interface OutfitWearHistoryEntry {
  id: string
  name: string
  source: 'recommendation' | 'custom'
  occasion: string
  wornAt: string
  itemCount: number
}

export interface UsageAnalytics {
  mostUsedItems: AnalyticsItem[]
  leastUsedItems: AnalyticsItem[]
  forgottenItems: AnalyticsItem[]
  forgottenAfterDays: number
  recentHistory: OutfitWearHistoryEntry[]
  totalWearEvents: number
  wardrobeUtilizationPercent: number
}

export interface AnalyticsDashboardData {
  overview: AnalyticsOverview
  wardrobe: WardrobeAnalytics
  usage: UsageAnalytics
}

export async function getAnalyticsDashboard(): Promise<AnalyticsDashboardData> {
  const [overview, wardrobe, usage] = await Promise.all([
    api.get<ApiResponse<AnalyticsOverview>>('/analytics/overview'),
    api.get<ApiResponse<WardrobeAnalytics>>('/analytics/wardrobe'),
    api.get<ApiResponse<UsageAnalytics>>('/analytics/usage'),
  ])
  return {
    overview: overview.data.data,
    wardrobe: wardrobe.data.data,
    usage: usage.data.data,
  }
}
