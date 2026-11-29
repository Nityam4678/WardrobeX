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
  isFavorite: boolean
  wornAt: string | null
  createdAt: string
}

export interface OutfitRecommendationsResult {
  recommendations: OutfitRecommendation[]
}

export const customOutfitSlotNames = [
  'top',
  'bottom',
  'outerwear',
  'footwear',
  'accessories',
] as const

export type CustomOutfitSlotName = (typeof customOutfitSlotNames)[number]

export type CustomOutfitItem = Pick<
  ClothingItem,
  'id' | 'name' | 'category' | 'imageUrl' | 'primaryColor' | 'formalityScore'
>

export type CustomOutfitSlots = Record<CustomOutfitSlotName, CustomOutfitItem | null>
export type CustomOutfitSlotItemIds = Record<CustomOutfitSlotName, string | null>

export interface CustomOutfit {
  id: string
  name: string
  score: number
  isFavorite: boolean
  slots: CustomOutfitSlots
  createdAt: string
  updatedAt: string
}

export interface CustomOutfitInput {
  name: string
  slots: CustomOutfitSlotItemIds
}

export interface CustomOutfitsResult {
  outfits: CustomOutfit[]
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
  input: { wornAt?: string; occasion?: OutfitGenerationInput['occasion'] } = {},
): Promise<{ id: string; wornAt: string; occasion: OutfitGenerationInput['occasion'] }> {
  const { data } = await api.post<
    ApiResponse<{
      id: string
      wornAt: string
      occasion: OutfitGenerationInput['occasion']
    }>
  >(`/outfits/recommendations/${id}/worn`, input)
  return data.data
}

export async function setRecommendationFavorite(
  id: string,
  favorite: boolean,
): Promise<{ id: string; isFavorite: boolean }> {
  const { data } = await api.patch<ApiResponse<{ id: string; isFavorite: boolean }>>(
    `/outfits/recommendations/${id}/favorite`,
    { favorite },
  )
  return data.data
}

export async function getCustomOutfits(): Promise<CustomOutfitsResult> {
  const { data } = await api.get<ApiResponse<CustomOutfitsResult>>('/outfits')
  return data.data
}

export async function getCustomOutfit(id: string): Promise<CustomOutfit> {
  const { data } = await api.get<ApiResponse<CustomOutfit>>(`/outfits/${id}`)
  return data.data
}

export async function createCustomOutfit(
  input: CustomOutfitInput,
): Promise<CustomOutfit> {
  const { data } = await api.post<ApiResponse<CustomOutfit>>('/outfits', input)
  return data.data
}

export async function updateCustomOutfit(
  id: string,
  input: CustomOutfitInput,
): Promise<CustomOutfit> {
  const { data } = await api.put<ApiResponse<CustomOutfit>>(`/outfits/${id}`, input)
  return data.data
}

export async function deleteCustomOutfit(id: string): Promise<void> {
  await api.delete(`/outfits/${id}`)
}

export async function setCustomOutfitFavorite(
  id: string,
  favorite: boolean,
): Promise<{ id: string; isFavorite: boolean }> {
  const { data } = await api.patch<ApiResponse<{ id: string; isFavorite: boolean }>>(
    `/outfits/${id}/favorite`,
    { favorite },
  )
  return data.data
}

export async function recordCustomOutfitWorn(
  id: string,
  input: { wornAt: string; occasion: OutfitGenerationInput['occasion'] },
): Promise<{ id: string; wornAt: string; occasion: OutfitGenerationInput['occasion'] }> {
  const { data } = await api.post<
    ApiResponse<{
      id: string
      wornAt: string
      occasion: OutfitGenerationInput['occasion']
    }>
  >(`/outfits/${id}/worn`, input)
  return data.data
}
