import { api, type ApiResponse } from './api'
import type { ClothingItem } from './wardrobe'

export const outfitOccasions = [
  'College',
  'Office',
  'Party',
  'Date',
  'Wedding',
  'Casual outing',
  'Travel',
  'Gym',
] as const

export interface OutfitWeather {
  temperatureC: number
  rainProbability: number
  humidity: number
  condition: string
}

export interface OutfitGenerationInput {
  occasion: (typeof outfitOccasions)[number]
  weather: OutfitWeather
  preferences: {
    preferredColors: string[]
    preferredStyle?: string
    formality?: number
    favoriteItemIds: string[]
  }
}

export type OutfitRecommendationItem = Pick<
  ClothingItem,
  'id' | 'name' | 'category' | 'imageUrl' | 'primaryColor' | 'style' | 'formalityScore'
>

export interface OutfitRecommendation {
  id: string
  occasion: (typeof outfitOccasions)[number]
  weather: OutfitWeather
  preferences: {
    preferredColors: string[]
    preferredStyle?: string
    formality?: number
  }
  items: OutfitRecommendationItem[]
  score: number
  colorHarmony: {
    type:
      'neutral' | 'monochromatic' | 'analogous' | 'complementary' | 'triadic' | 'tonal'
    explanation: string
  }
  occasionSuitability: string
  weatherSuitability: string
  stylingTips: string[]
  stylingTipsSource: 'ai' | 'rules'
  wornAt: string | null
  createdAt: string
}

export interface OutfitRecommendationsResult {
  recommendations: OutfitRecommendation[]
}

export async function generateOutfits(
  input: OutfitGenerationInput,
): Promise<OutfitRecommendationsResult> {
  const { data } = await api.post<ApiResponse<OutfitRecommendationsResult>>(
    '/outfits/generate',
    input,
  )
  return data.data
}

export async function getOutfitRecommendations(
  limit = 10,
): Promise<OutfitRecommendationsResult> {
  const { data } = await api.get<ApiResponse<OutfitRecommendationsResult>>(
    '/outfits/recommendations',
    { params: { limit } },
  )
  return data.data
}

export async function markOutfitWorn(
  id: string,
): Promise<{ id: string; wornAt: string }> {
  const { data } = await api.post<ApiResponse<{ id: string; wornAt: string }>>(
    `/outfits/recommendations/${id}/worn`,
  )
  return data.data
}
