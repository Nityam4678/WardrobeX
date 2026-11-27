import { z } from 'zod'

const objectId = z.string().regex(/^[a-f\d]{24}$/i)

const slotsSchema = z
  .object({
    top: objectId.nullable(),
    bottom: objectId.nullable(),
    outerwear: objectId.nullable(),
    footwear: objectId.nullable(),
    accessories: objectId.nullable(),
  })
  .strict()
  .superRefine((slots, context) => {
    const itemIds = Object.values(slots).filter(
      (itemId): itemId is string => itemId !== null,
    )
    if (itemIds.length === 0) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Add at least one wardrobe item to the outfit.',
      })
    }

    if (new Set(itemIds).size !== itemIds.length) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'A wardrobe item can only be used in one outfit slot.',
      })
    }
  })

export const customOutfitBodySchema = z
  .object({
    name: z.string().trim().min(1).max(60),
    slots: slotsSchema,
  })
  .strict()

export const customOutfitParamsSchema = z.object({ id: objectId })

export type CustomOutfitBody = z.infer<typeof customOutfitBodySchema>
export type CustomOutfitItemIds = CustomOutfitBody['slots']
