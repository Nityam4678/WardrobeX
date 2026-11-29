import { z } from 'zod'
import { outfitOccasions } from './outfit.validators.js'

const pastDateTime = z
  .string()
  .datetime({ offset: true })
  .refine((value) => new Date(value).getTime() <= Date.now(), {
    message: 'Worn date cannot be in the future.',
  })

export const recommendationWearBodySchema = z
  .object({
    wornAt: pastDateTime.optional(),
    occasion: z.enum(outfitOccasions).optional(),
  })
  .strict()

export const customOutfitWearBodySchema = z
  .object({
    wornAt: pastDateTime.optional(),
    occasion: z.enum(outfitOccasions),
  })
  .strict()

export const favoriteOutfitBodySchema = z.object({ favorite: z.boolean() }).strict()

export type RecommendationWearBody = z.infer<typeof recommendationWearBodySchema>
export type CustomOutfitWearBody = z.infer<typeof customOutfitWearBodySchema>
