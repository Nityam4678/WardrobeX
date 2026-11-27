import { api, type ApiResponse } from './api'

export interface ShoppingProduct {
  id: string
  name: string
  brand: string
  imageUrl: string
  productUrl: string
  price: {
    amount: number
    currency: 'INR'
    displayAmount: string
  }
  availability: 'IN_STOCK' | 'IN_STOCK_SCARCE' | 'LEADTIME'
}

export interface ShoppingSuggestion {
  slot: 'top' | 'bottom' | 'outerwear' | 'footwear' | 'accessories'
  label: string
  searchTerms: string
  suggestedColor: string
  suggestedStyle: string
  whyItMatches: string
  closetAlternativeCount: number
  status: 'closet_alternative' | 'shopping' | 'catalog_unavailable' | 'no_results'
  products: ShoppingProduct[]
}

export interface ShoppingRecommendation {
  id: string
  itemIds: string[]
  brand?: string
  minPrice?: number
  maxPrice?: number
  catalogStatus: 'ready' | 'not_configured' | 'no_results' | 'not_needed'
  catalogMessage?: string
  suggestions: ShoppingSuggestion[]
  createdAt: string
  expiresAt: string
}

export interface ShoppingRecommendationsResult {
  recommendations: ShoppingRecommendation[]
}

export interface MissingItemsInput {
  itemIds: string[]
  brand?: string
  minPrice?: number
  maxPrice?: number
}

export async function findMissingItems(
  input: MissingItemsInput,
): Promise<ShoppingRecommendation> {
  const { data } = await api.post<ApiResponse<ShoppingRecommendation>>(
    '/shopping/missing-items',
    input,
  )
  return data.data
}

export async function getShoppingRecommendations(
  limit = 10,
): Promise<ShoppingRecommendationsResult> {
  const { data } = await api.get<ApiResponse<ShoppingRecommendationsResult>>(
    '/shopping/recommendations',
    { params: { limit } },
  )
  return data.data
}
