import { afterEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  env: { GEMINI_API_KEY: '', GEMINI_MODEL: 'test-model' },
}))

vi.mock('../config/env.js', () => ({ env: mocks.env }))

import { outfitGenerationSchema } from '../validators/outfit.validators.js'
import type { OutfitCandidate } from './outfitRecommendations.js'
import { generateOutfitStyling } from './outfitStyling.js'

const request = outfitGenerationSchema.parse({
  occasion: 'Office',
  weather: {
    temperatureC: 18,
    rainProbability: 10,
    humidity: 50,
    condition: 'Cloudy',
  },
})

const candidate: OutfitCandidate = {
  signature: 'item-1:item-2:item-3',
  items: [
    {
      id: 'item-1',
      name: 'Personal outfit name',
      category: 'Shirts',
      imageUrl: 'https://images.example.test/shirt.webp',
      primaryColor: 'Blue',
      secondaryColors: [],
      fabric: '',
      season: 'All season',
      suitableSeasons: [],
      formalityScore: 4,
      style: 'Business casual',
      suitableOccasions: ['Office'],
      tags: [],
    },
  ],
  score: 88,
  colorHarmony: {
    type: 'neutral',
    explanation: 'Neutral accents keep the palette balanced.',
    score: 93,
  },
  occasionSuitability: 'Suitable for office.',
  weatherSuitability: 'Suitable for 18°C.',
  stylingTips: ['Keep the look polished.', 'Choose a simple accessory.'],
}

afterEach(() => {
  mocks.env.GEMINI_API_KEY = ''
  vi.unstubAllGlobals()
})

describe('outfit styling explanations', () => {
  it('uses clearly identified rule-based tips when the Gemini key is not configured', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)

    const result = await generateOutfitStyling([candidate], request)

    expect(result.source).toBe('rules')
    expect(result.tipsBySignature.get(candidate.signature)).toEqual(candidate.stylingTips)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('uses Gemini only for tips while preserving recommendation identity', async () => {
    mocks.env.GEMINI_API_KEY = 'test-key'
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      recommendations: [
                        {
                          id: 'look-1',
                          tips: [
                            'Keep the shirt tucked for a polished finish.',
                            'Add a simple belt.',
                          ],
                        },
                      ],
                    }),
                  },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      ),
    )
    vi.stubGlobal('fetch', fetchMock)

    const result = await generateOutfitStyling([candidate], request)

    expect(result.source).toBe('ai')
    expect(result.tipsBySignature.get(candidate.signature)).toHaveLength(2)
    const requestBody = JSON.parse(fetchMock.mock.calls[0]?.[1]?.body as string) as {
      contents: Array<{ parts: Array<{ text: string }> }>
    }
    const prompt = requestBody.contents[0]?.parts[0]?.text ?? ''
    expect(prompt).not.toContain('Personal outfit name')
    expect(prompt).toContain('"id":"look-1"')
  })

  it('surfaces invalid provider output instead of silently substituting AI tips', async () => {
    mocks.env.GEMINI_API_KEY = 'test-key'
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            candidates: [{ content: { parts: [{ text: '{"recommendations":[]}' }] } }],
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        ),
      ),
    )

    await expect(generateOutfitStyling([candidate], request)).rejects.toThrow(
      'The outfit styling service returned invalid styling tips.',
    )
  })
})
