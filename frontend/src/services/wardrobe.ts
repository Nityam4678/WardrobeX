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
  formality: string
  suitableOccasions: string[]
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
  formality: string
  suitableOccasions: string[]
  tags: string[]
  image: File | null
}

function toFormData(input: ClothingItemInput): FormData {
  const formData = new FormData()
  const { image, ...details } = input
  formData.append('data', JSON.stringify(details))
  if (image) formData.append('image', image)
  return formData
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

export async function createClothingItem(
  input: ClothingItemInput,
): Promise<ClothingItem> {
  const { data } = await api.post<ApiResponse<ClothingItem>>(
    '/wardrobe',
    toFormData(input),
    { headers: { 'Content-Type': 'multipart/form-data' } },
  )
  return data.data
}

export async function updateClothingItem(
  id: string,
  input: ClothingItemInput,
): Promise<ClothingItem> {
  const { data } = await api.put<ApiResponse<ClothingItem>>(
    `/wardrobe/${id}`,
    toFormData(input),
    { headers: { 'Content-Type': 'multipart/form-data' } },
  )
  return data.data
}

export async function removeClothingItem(id: string): Promise<void> {
  await api.delete(`/wardrobe/${id}`)
}
