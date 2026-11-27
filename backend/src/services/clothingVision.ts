import { z } from 'zod'
import { env } from '../config/env.js'
import {
  clothingRecognitionSchema,
  type ClothingRecognition,
} from '../validators/clothingRecognition.validators.js'
import { AppError } from '../utils/AppError.js'

const GEMINI_ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/models'

const responseSchema = z
  .object({
    candidates: z
      .array(
        z
          .object({
            content: z.object({
              parts: z.array(z.object({ text: z.string().optional() }).passthrough()),
            }),
          })
          .passthrough(),
      )
      .optional(),
  })
  .passthrough()

const recognitionPrompt = `Analyze the single clothing item in this transparent-background image.
Return only JSON with exactly these fields:
category, subCategory, primaryColor, secondaryColors, fabric, fabricConfidence,
pattern, style, formalityScore, seasons, occasions, description, confidence, uncertainFields.

Rules:
- category must be exactly one of: Shirts, T-shirts, Trousers, Jeans, Jackets, Hoodies, Sweaters, Shoes, Sneakers, Accessories, Ethnic wear, Dresses, Others.
- style must be one of: Casual, Formal, Streetwear, Traditional, Sporty, Smart casual, Business casual, Other.
- seasons may contain only Spring, Summer, Fall, Winter. Use an empty array if unclear.
- formalityScore is an integer from 1 (very casual) to 5 (very formal).
- Describe visible evidence only. Never claim fabric is certain from an image. Set fabric to null when it cannot be distinguished visually; fabricConfidence may only be low or medium.
- Set confidence from 0 to 1 for the overall analysis. Add uncertain field names to uncertainFields whenever a value is a guess or cannot be distinguished.
- Do not infer hidden labels, exact material composition, brand, or identity.
- Keep description concise and limited to visible attributes.`

export async function identifyClothing(
  transparentPng: Buffer,
): Promise<ClothingRecognition> {
  if (!env.GEMINI_API_KEY) {
    throw new AppError(503, 'Clothing vision analysis is not configured.')
  }

  let response: Response
  try {
    response = await fetch(
      `${GEMINI_ENDPOINT}/${encodeURIComponent(env.GEMINI_MODEL)}:generateContent?key=${encodeURIComponent(env.GEMINI_API_KEY)}`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                { text: recognitionPrompt },
                {
                  inlineData: {
                    mimeType: 'image/png',
                    data: transparentPng.toString('base64'),
                  },
                },
              ],
            },
          ],
          generationConfig: { responseMimeType: 'application/json' },
        }),
        signal: AbortSignal.timeout(45_000),
      },
    )
  } catch {
    throw new AppError(502, 'The clothing vision service could not be reached.')
  }

  if (!response.ok) {
    if (response.status === 401 || response.status === 403) {
      throw new AppError(503, 'The clothing vision service credentials are invalid.')
    }
    if (response.status === 429) {
      throw new AppError(503, 'The clothing vision service is temporarily rate-limited.')
    }
    throw new AppError(502, 'The clothing vision service could not analyze this image.')
  }

  let responseBody: unknown
  try {
    responseBody = await response.json()
  } catch {
    throw new AppError(502, 'The clothing vision service returned an invalid response.')
  }
  const result = responseSchema.safeParse(responseBody)
  const text = result.success
    ? result.data.candidates?.[0]?.content.parts.find((part) => part.text)?.text
    : undefined
  if (!text) {
    throw new AppError(
      502,
      'The clothing vision service returned no structured analysis.',
    )
  }

  let parsed: unknown
  try {
    parsed = JSON.parse(text) as unknown
  } catch {
    throw new AppError(502, 'The clothing vision service returned invalid JSON.')
  }

  const analysis = clothingRecognitionSchema.safeParse(parsed)
  if (!analysis.success) {
    throw new AppError(
      502,
      'The clothing vision service returned invalid clothing attributes.',
    )
  }
  return analysis.data
}
