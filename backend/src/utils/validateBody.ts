import { z } from 'zod'
import { AppError } from './AppError.js'

export function validateBody<Schema extends z.ZodType>(
  schema: Schema,
  value: unknown,
): z.infer<Schema> {
  const parsed = schema.safeParse(value)

  if (!parsed.success) {
    throw new AppError(
      400,
      'Request validation failed.',
      parsed.error.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      })),
    )
  }

  return parsed.data
}
