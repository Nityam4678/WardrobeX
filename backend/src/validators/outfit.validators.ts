import { z } from 'zod'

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

const objectId = z.string().regex(/^[a-f\d]{24}$/i)

const outfitPreferencesSchema = z
  .object({
    preferredColors: z.array(z.string().trim().min(1).max(40)).max(8).default([]),
    preferredStyle: z.string().trim().min(1).max(40).optional(),
    formality: z.number().int().min(1).max(5).optional(),
    favoriteItemIds: z.array(objectId).max(30).default([]),
  })
  .strict()

export const outfitGenerationSchema = z
  .object({
    occasion: z.enum(outfitOccasions),
    weather: z
      .object({
        temperatureC: z.number().min(-50).max(60),
        rainProbability: z.number().min(0).max(100),
        humidity: z.number().min(0).max(100),
        condition: z.string().trim().min(1).max(40),
      })
      .strict(),
    preferences: outfitPreferencesSchema.default({
      preferredColors: [],
      favoriteItemIds: [],
    }),
  })
  .strict()

export const outfitRecommendationsQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(30).default(10),
})

export const markOutfitWornParamsSchema = z.object({
  id: objectId,
})

export type OutfitGenerationInput = z.infer<typeof outfitGenerationSchema>
export type OutfitOccasion = (typeof outfitOccasions)[number]
