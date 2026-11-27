import { api, type ApiResponse } from './api'

export const clothingCategories = [
  'Shirts',
  'T-shirts',
  'Trousers',
  'Jeans',
  'Jackets',
  'Hoodies',
  'Sweaters',
  'Shoes',
  'Sneakers',
  'Accessories',
  'Ethnic wear',
  'Dresses',
  'Others',
] as const

export const clothingSeasons = [
  'All season',
  'Spring',
  'Summer',
  'Fall',
  'Winter',
] as const

export interface ClothingItem {
  id: string
  name: string
  category: (typeof clothingCategories)[number]
  subCategory: string
  imageUrl: string
  originalImageUrl: string
  primaryColor: string
  secondaryColors: string[]
  fabric: string
  pattern: string
  season: (typeof clothingSeasons)[number]
  suitableSeasons: string[]
  formality: string
  formalityScore: number
  style: string
  suitableOccasions: string[]
  description: string
  tags: string[]
  createdAt: string
  updatedAt: string
}

export interface WardrobeQuery {
  page: number
  limit: number
  search?: string
  category?: string
  color?: string
  season?: string
  occasion?: string
  sort: 'recent' | 'category'
}

export interface WardrobeResult {
  items: ClothingItem[]
  pagination: { page: number; limit: number; total: number; pages: number }
  stats: { total: number; categories: Array<{ _id: string; count: number }> }
}

export interface ClothingItemInput {
  name: string
  category: string
  subCategory: string
  primaryColor: string
  secondaryColors: string[]
  fabric: string
  pattern: string
  season: string
  suitableSeasons: string[]
  formality: string
  formalityScore: number
  style: string
  suitableOccasions: string[]
  description: string
  tags: string[]
  image?: File | null
}

export interface ClothingAnalysis {
  analysisId: string
  originalImageUrl: string
  processedImageUrl: string
  attributes: {
    category: ClothingItem['category']
    subCategory: string
    primaryColor: string
    secondaryColors: string[]
    fabric: string | null
    fabricConfidence: 'low' | 'medium'
    pattern: string
    style: string
    formalityScore: number
    seasons: string[]
    occasions: string[]
    description: string
    confidence: number
    uncertainFields: string[]
  }
}

export interface SaveAnalyzedClothingInput {
  analysisId: string
  itemId?: string
  data: Omit<ClothingItemInput, 'image'>
}

export async function analyzeClothing(
  image: File,
  onUploadProgress: (progress: number) => void,
): Promise<ClothingAnalysis> {
  const formData = new FormData()
  formData.append('image', image)
  const { data } = await api.post<ApiResponse<ClothingAnalysis>>(
    '/ai/analyze-clothing',
    formData,
    {
      headers: { 'Content-Type': 'multipart/form-data' },
      onUploadProgress: (event) => {
        if (event.total) {
          onUploadProgress(Math.round((event.loaded / event.total) * 35))
        }
      },
    },
  )
  return data.data
}

export async function getWardrobe(query: WardrobeQuery): Promise<WardrobeResult> {
  const { data } = await api.get<ApiResponse<WardrobeResult>>('/wardrobe', {
    params: query,
  })
  return data.data
}

export async function getClothingItem(id: string): Promise<ClothingItem> {
  const { data } = await api.get<ApiResponse<ClothingItem>>(`/wardrobe/${id}`)
  return data.data
}

export async function saveAnalyzedClothingItem(
  input: SaveAnalyzedClothingInput,
): Promise<ClothingItem> {
  const { data } = await api.post<ApiResponse<ClothingItem>>('/wardrobe/upload', input)
  return data.data
}

export async function updateClothingItem(
  id: string,
  input: ClothingItemInput,
): Promise<ClothingItem> {
  const details = { ...input }
  delete details.image
  const { data } = await api.put<ApiResponse<ClothingItem>>(`/wardrobe/${id}`, details)
  return data.data
}

export async function removeClothingItem(id: string): Promise<void> {
  await api.delete(`/wardrobe/${id}`)
}
