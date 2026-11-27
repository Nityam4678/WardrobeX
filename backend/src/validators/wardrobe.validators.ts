import { z } from 'zod'
import { clothingCategories, clothingSeasons } from '../models/ClothingItem.js'

function parseStringArray(value: unknown): unknown {
  if (typeof value !== 'string') return value
  try {
    return JSON.parse(value) as unknown
  } catch {
    return value.split(',').map((item) => item.trim())
  }
}

const stringArray = z.preprocess(
  parseStringArray,
  z.array(z.string().trim().min(1).max(40)).max(12),
)

export const clothingItemSchema = z.object({
  name: z.string().trim().min(1).max(100),
  category: z.enum(clothingCategories),
  subCategory: z.string().trim().max(60).default(''),
  primaryColor: z.string().trim().min(1).max(40),
  secondaryColors: stringArray.default([]),
  fabric: z.string().trim().max(60).default(''),
  pattern: z.string().trim().max(60).default(''),
  season: z.enum(clothingSeasons).default('All season'),
  suitableSeasons: z.array(z.string().trim().min(1).max(20)).max(4).default([]),
  formality: z.string().trim().max(40).default('Casual'),
  formalityScore: z.coerce.number().int().min(1).max(5).default(2),
  style: z.string().trim().max(40).default('Casual'),
  suitableOccasions: stringArray.default([]),
  description: z.string().trim().max(240).default(''),
  tags: stringArray.default([]),
})

export const clothingItemUpdateSchema = clothingItemSchema.partial()

export const saveAnalyzedClothingSchema = z.object({
  analysisId: z.string().regex(/^[a-f\d]{24}$/i),
  itemId: z
    .string()
    .regex(/^[a-f\d]{24}$/i)
    .optional(),
  data: clothingItemSchema,
})

export const wardrobeQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(48).default(12),
  search: z.string().trim().max(100).default(''),
  category: z.enum(clothingCategories).optional(),
  color: z.string().trim().max(40).optional(),
  season: z.enum(clothingSeasons).optional(),
  occasion: z.string().trim().max(40).optional(),
  sort: z.enum(['recent', 'category']).default('recent'),
})
