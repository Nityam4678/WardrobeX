import { describe, expect, it } from 'vitest'
import { outfitGenerationSchema } from '../validators/outfit.validators.js'
import {
  analyzeColorHarmony,
  generateOutfitRecommendations,
  outfitSignature,
  type RecommendationGarment,
} from './outfitRecommendations.js'

const request = outfitGenerationSchema.parse({
  occasion: 'College',
  weather: {
    temperatureC: 21,
    rainProbability: 15,
    humidity: 45,
    condition: 'Clear',
  },
})

function garment(
  id: string,
  category: RecommendationGarment['category'],
  primaryColor: string,
  options: Partial<RecommendationGarment> = {},
): RecommendationGarment {
  return {
    id,
    name: id,
    category,
    imageUrl: `https://images.example.test/${id}.webp`,
    primaryColor,
    secondaryColors: [],
    fabric: '',
    season: 'All season',
    suitableSeasons: [],
    formalityScore: 2,
    style: 'Casual',
    suitableOccasions: [],
    tags: [],
    ...options,
  }
}

function basicWardrobe(): RecommendationGarment[] {
  return [
    garment('top-1', 'T-shirts', 'Blue'),
    garment('top-2', 'Shirts', 'Red'),
    garment('top-3', 'Hoodies', 'Green'),
    garment('bottom-1', 'Jeans', 'Black'),
    garment('bottom-2', 'Trousers', 'Beige'),
    garment('bottom-3', 'Jeans', 'Blue'),
    garment('shoe-1', 'Sneakers', 'White'),
    garment('shoe-2', 'Shoes', 'Brown'),
    garment('shoe-3', 'Sneakers', 'Gray'),
  ]
}

describe('deterministic outfit recommendation engine', () => {
  it('creates several distinct, scored outfits from compatible wardrobe pieces', () => {
    const recommendations = generateOutfitRecommendations(
      basicWardrobe(),
      request,
      new Map(),
      new Set(),
    )

    expect(recommendations.length).toBeGreaterThanOrEqual(3)
    expect(
      new Set(recommendations.map((recommendation) => recommendation.signature)).size,
    ).toBe(recommendations.length)
    for (const recommendation of recommendations) {
      expect(recommendation.score).toBeGreaterThanOrEqual(0)
      expect(recommendation.score).toBeLessThanOrEqual(100)
      expect(
        recommendation.items.some((item) =>
          ['Shoes', 'Sneakers'].includes(item.category),
        ),
      ).toBe(true)
      expect(recommendation.colorHarmony.explanation).not.toBe('')
    }
  })

  it('filters explicit occasion and season mismatches', () => {
    const wardrobe = basicWardrobe().map((item) => {
      if (item.id === 'top-1') {
        return { ...item, suitableOccasions: ['Wedding'], suitableSeasons: ['Winter'] }
      }
      return item
    })

    const recommendations = generateOutfitRecommendations(
      wardrobe,
      request,
      new Map(),
      new Set(),
    )

    expect(recommendations.length).toBeGreaterThan(0)
    expect(
      recommendations.every((recommendation) =>
        recommendation.items.every((item) => item.id !== 'top-1'),
      ),
    ).toBe(true)
  })

  it('gives explicitly favorited pieces additional recommendation weight', () => {
    const favoriteId = '000000000000000000000003'
    const wardrobe = basicWardrobe().map((item) =>
      item.id === 'top-3' ? { ...item, id: favoriteId } : item,
    )
    const preferenceRequest = outfitGenerationSchema.parse({
      ...request,
      preferences: {
        preferredColors: ['Black'],
        favoriteItemIds: [favoriteId],
      },
    })
    const recommendations = generateOutfitRecommendations(
      wardrobe,
      preferenceRequest,
      new Map(),
      new Set(),
    )

    expect(recommendations[0]?.items.some((item) => item.id === favoriteId)).toBe(true)
  })

  it('adds a layer for cold weather and filters rain-sensitive fabrics in the rain', () => {
    const coldWeatherRequest = outfitGenerationSchema.parse({
      ...request,
      weather: {
        temperatureC: 5,
        rainProbability: 20,
        humidity: 50,
        condition: 'Snow',
      },
    })
    const coldWardrobe = [
      ...basicWardrobe(),
      garment('jacket-1', 'Jackets', 'Black', {
        season: 'Winter',
        suitableSeasons: ['Winter'],
      }),
    ]
    const coldRecommendations = generateOutfitRecommendations(
      coldWardrobe,
      coldWeatherRequest,
      new Map(),
      new Set(),
    )
    expect(
      coldRecommendations.some((recommendation) =>
        recommendation.items.some((item) => item.category === 'Jackets'),
      ),
    ).toBe(true)

    const rainyRequest = outfitGenerationSchema.parse({
      ...request,
      weather: {
        temperatureC: 21,
        rainProbability: 25,
        humidity: 60,
        condition: 'Drizzle',
      },
    })
    const rainyWardrobe = basicWardrobe().map((item) =>
      item.id === 'shoe-1' ? { ...item, fabric: 'Suede' } : item,
    )
    rainyWardrobe.push(garment('silk-top', 'Shirts', 'White', { fabric: 'Silk' }))
    const rainyRecommendations = generateOutfitRecommendations(
      rainyWardrobe,
      rainyRequest,
      new Map(),
      new Set(),
    )
    expect(
      rainyRecommendations.every((recommendation) =>
        recommendation.items.every((item) => item.id !== 'shoe-1'),
      ),
    ).toBe(true)
    expect(
      rainyRecommendations.every((recommendation) =>
        recommendation.items.every((item) => item.id !== 'silk-top'),
      ),
    ).toBe(true)
  })

  it('prefers recorded breathable fabrics during hot weather', () => {
    const hotWeatherRequest = outfitGenerationSchema.parse({
      ...request,
      weather: {
        temperatureC: 32,
        rainProbability: 5,
        humidity: 75,
        condition: 'Clear',
      },
    })
    const unrecordedFabrics = generateOutfitRecommendations(
      basicWardrobe(),
      hotWeatherRequest,
      new Map(),
      new Set(),
    )
    const breathableWardrobe = basicWardrobe().map((item) => ({
      ...item,
      fabric: 'Cotton',
    }))
    const breathableRecommendations = generateOutfitRecommendations(
      breathableWardrobe,
      hotWeatherRequest,
      new Map(),
      new Set(),
    )

    expect(breathableRecommendations[0]?.score).toBeGreaterThan(
      unrecordedFabrics[0]?.score ?? 0,
    )
    expect(breathableRecommendations[0]?.weatherSuitability).toContain(
      'Breathable fabrics are included',
    )
  })

  it('prefers less-worn pieces and avoids recently recommended signatures', () => {
    const wardrobe = basicWardrobe()
    const firstSet = generateOutfitRecommendations(
      wardrobe,
      request,
      new Map(),
      new Set(),
    )
    const previousSignatures = new Set(
      firstSet.map((recommendation) => recommendation.signature),
    )
    const repeatedSignature = outfitSignature([wardrobe[0]!, wardrobe[3]!, wardrobe[6]!])
    const wearStats = new Map([
      ['top-2', { count: 8, lastWornAt: new Date() }],
      ['bottom-2', { count: 8, lastWornAt: new Date() }],
      ['shoe-2', { count: 8, lastWornAt: new Date() }],
    ])
    const recommendations = generateOutfitRecommendations(
      wardrobe,
      request,
      wearStats,
      new Set([...previousSignatures, repeatedSignature]),
    )

    expect(recommendations.every((item) => !previousSignatures.has(item.signature))).toBe(
      true,
    )
    expect(recommendations[0]?.signature).not.toBe(repeatedSignature)
    expect(
      recommendations[0]?.items.some((item) =>
        ['top-2', 'bottom-2', 'shoe-2'].includes(item.id),
      ),
    ).toBe(false)
  })

  it('identifies neutral, monochromatic, analogous, complementary, and triadic palettes', () => {
    expect(
      analyzeColorHarmony([
        { primaryColor: 'Black', secondaryColors: [] },
        { primaryColor: 'White', secondaryColors: [] },
      ]).type,
    ).toBe('neutral')
    expect(
      analyzeColorHarmony([
        { primaryColor: 'Red', secondaryColors: [] },
        { primaryColor: 'Burgundy', secondaryColors: [] },
      ]).type,
    ).toBe('monochromatic')
    expect(
      analyzeColorHarmony([
        { primaryColor: 'Red', secondaryColors: [] },
        { primaryColor: 'Orange', secondaryColors: [] },
      ]).type,
    ).toBe('analogous')
    expect(
      analyzeColorHarmony([
        { primaryColor: 'Red', secondaryColors: [] },
        { primaryColor: 'Orange', secondaryColors: [] },
        { primaryColor: 'Yellow', secondaryColors: [] },
      ]).type,
    ).toBe('analogous')
    expect(
      analyzeColorHarmony([
        { primaryColor: 'Red', secondaryColors: [] },
        { primaryColor: 'Green', secondaryColors: [] },
      ]).type,
    ).toBe('complementary')
    expect(
      analyzeColorHarmony([
        { primaryColor: 'Red', secondaryColors: [] },
        { primaryColor: 'Yellow', secondaryColors: [] },
        { primaryColor: 'Blue', secondaryColors: [] },
      ]).type,
    ).toBe('triadic')
  })
})
