import { z } from 'zod'
import { clothingCategories } from '../models/ClothingItem.js'

export const clothingRecognitionSchema = z
  .object({
    category: z.enum(clothingCategories),
    subCategory: z.string().trim().min(1).max(60),
    primaryColor: z.string().trim().min(1).max(40),
    secondaryColors: z.array(z.string().trim().min(1).max(40)).max(8),
    fabric: z.string().trim().max(60).nullable(),
    fabricConfidence: z.enum(['low', 'medium']),
    pattern: z.string().trim().min(1).max(40),
    style: z.enum([
      'Casual',
      'Formal',
      'Streetwear',
      'Traditional',
      'Sporty',
      'Smart casual',
      'Business casual',
      'Other',
    ]),
    formalityScore: z.number().int().min(1).max(5),
    seasons: z.array(z.enum(['Spring', 'Summer', 'Fall', 'Winter'])).max(4),
    occasions: z.array(z.string().trim().min(1).max(40)).max(12),
    description: z.string().trim().min(1).max(240),
    confidence: z.number().min(0).max(1),
    uncertainFields: z.array(z.string().trim().min(1).max(40)).max(12),
  })
  .strict()
  .superRefine((value, context) => {
    if (value.fabric === null && value.fabricConfidence !== 'low') {
      context.addIssue({
        code: 'custom',
        path: ['fabricConfidence'],
        message: 'A fabric that cannot be identified must have low confidence.',
      })
    }
  })

export type ClothingRecognition = z.infer<typeof clothingRecognitionSchema>
