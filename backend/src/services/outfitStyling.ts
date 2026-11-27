import { z } from 'zod'
import { env } from '../config/env.js'
import type { OutfitCandidate } from './outfitRecommendations.js'
import type { OutfitGenerationInput } from '../validators/outfit.validators.js'
import { AppError } from '../utils/AppError.js'

const GEMINI_ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/models'

const providerResponseSchema = z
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

const stylingResponseSchema = z
  .object({
    recommendations: z
      .array(
        z
          .object({
            id: z.string().regex(/^look-\d+$/),
            tips: z.array(z.string().trim().min(1).max(180)).min(2).max(3),
          })
          .strict(),
      )
      .min(1)
      .max(5),
  })
  .strict()

export interface OutfitStylingResult {
  source: 'ai' | 'rules'
  tipsBySignature: Map<string, string[]>
}

function ruleBasedResult(candidates: OutfitCandidate[]): OutfitStylingResult {
  return {
    source: 'rules',
    tipsBySignature: new Map(
      candidates.map((candidate) => [candidate.signature, candidate.stylingTips]),
    ),
  }
}

export async function generateOutfitStyling(
  candidates: OutfitCandidate[],
  request: OutfitGenerationInput,
): Promise<OutfitStylingResult> {
  if (!env.GEMINI_API_KEY) return ruleBasedResult(candidates)

  const looks = candidates.map((candidate, index) => ({
    id: `look-${index + 1}`,
    items: candidate.items.map((item) => ({
      category: item.category,
      color: item.primaryColor,
      style: item.style,
      formality: item.formalityScore,
    })),
    colorHarmony: candidate.colorHarmony.type,
  }))
  const prompt = `Write natural, concise styling tips for these already-selected outfits.
Do not change, add, remove, or replace any clothing items. Only return JSON in this exact shape:
{"recommendations":[{"id":"look-1","tips":["tip one","tip two"]}]}
Return one entry for every look, using its exact id once. Provide 2 or 3 practical tips per look.
Use only the supplied item details and this context: occasion=${request.occasion},
temperatureC=${request.weather.temperatureC}, rainProbability=${request.weather.rainProbability},
humidity=${request.weather.humidity}, condition=${request.weather.condition}.
Do not claim materials, weather protection, or garment features that are not supplied.
Looks: ${JSON.stringify(looks)}`

  let response: Response
  try {
    response = await fetch(
      `${GEMINI_ENDPOINT}/${encodeURIComponent(env.GEMINI_MODEL)}:generateContent?key=${encodeURIComponent(env.GEMINI_API_KEY)}`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: 'application/json' },
        }),
        signal: AbortSignal.timeout(30_000),
      },
    )
  } catch {
    throw new AppError(502, 'The outfit styling service could not be reached.')
  }

  if (!response.ok) {
    if (response.status === 401 || response.status === 403) {
      throw new AppError(503, 'The outfit styling service credentials are invalid.')
    }
    if (response.status === 429) {
      throw new AppError(503, 'The outfit styling service is temporarily rate-limited.')
    }
    throw new AppError(502, 'The outfit styling service could not generate styling tips.')
  }

  let responseBody: unknown
  try {
    responseBody = await response.json()
  } catch {
    throw new AppError(502, 'The outfit styling service returned an invalid response.')
  }
  const providerResponse = providerResponseSchema.safeParse(responseBody)
  const text = providerResponse.success
    ? providerResponse.data.candidates?.[0]?.content.parts.find((part) => part.text)?.text
    : undefined
  if (!text) {
    throw new AppError(502, 'The outfit styling service returned no structured tips.')
  }

  let parsed: unknown
  try {
    parsed = JSON.parse(text) as unknown
  } catch {
    throw new AppError(502, 'The outfit styling service returned invalid JSON.')
  }
  const result = stylingResponseSchema.safeParse(parsed)
  if (!result.success) {
    throw new AppError(502, 'The outfit styling service returned invalid styling tips.')
  }

  const expectedIds = new Set(looks.map((look) => look.id))
  const receivedIds = new Set(result.data.recommendations.map((look) => look.id))
  if (
    result.data.recommendations.length !== expectedIds.size ||
    receivedIds.size !== expectedIds.size ||
    [...expectedIds].some((id) => !receivedIds.has(id))
  ) {
    throw new AppError(
      502,
      'The outfit styling service returned incomplete recommendations.',
    )
  }

  return {
    source: 'ai',
    tipsBySignature: new Map(
      candidates.map((candidate, index) => {
        const lookId = `look-${index + 1}`
        const tips = result.data.recommendations.find((look) => look.id === lookId)?.tips
        if (!tips)
          throw new AppError(502, 'The outfit styling service omitted styling tips.')
        return [candidate.signature, tips]
      }),
    ),
  }
}
