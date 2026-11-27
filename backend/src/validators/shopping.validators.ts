import { z } from 'zod'

const objectId = z.string().regex(/^[a-f\d]{24}$/i)

export const missingItemsBodySchema = z
  .object({
    itemIds: z.array(objectId).min(1).max(20),
    brand: z.string().trim().min(1).max(80).optional(),
    minPrice: z.number().positive().max(500_000).optional(),
    maxPrice: z.number().positive().max(500_000).optional(),
  })
  .strict()
  .superRefine((input, context) => {
    if (new Set(input.itemIds).size !== input.itemIds.length) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['itemIds'],
        message: 'A wardrobe item can only be selected once.',
      })
    }
    if (
      input.minPrice !== undefined &&
      input.maxPrice !== undefined &&
      input.minPrice > input.maxPrice
    ) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['maxPrice'],
        message: 'Maximum price must be greater than or equal to minimum price.',
      })
    }
  })

export const shoppingRecommendationsQuerySchema = z
  .object({ limit: z.coerce.number().int().min(1).max(20).default(10) })
  .strict()

export type MissingItemsBody = z.infer<typeof missingItemsBodySchema>
