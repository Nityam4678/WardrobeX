import { z } from 'zod'

export const weatherLocationQuerySchema = z
  .object({
    city: z.string().trim().min(1).max(100).optional(),
    lat: z.coerce.number().min(-90).max(90).optional(),
    lon: z.coerce.number().min(-180).max(180).optional(),
  })
  .strict()
  .superRefine((query, context) => {
    const hasCity = Boolean(query.city)
    const hasLatitude = query.lat !== undefined
    const hasLongitude = query.lon !== undefined

    if (hasCity && (hasLatitude || hasLongitude)) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Provide a city or coordinates, not both.',
      })
    }
    if (!hasCity && (!hasLatitude || !hasLongitude)) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Provide a city or both latitude and longitude.',
      })
    }
  })

export type WeatherLocationQuery = z.infer<typeof weatherLocationQuerySchema>
