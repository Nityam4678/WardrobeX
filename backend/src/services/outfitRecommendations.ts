import type {
  OutfitGenerationInput,
  OutfitOccasion,
} from '../validators/outfit.validators.js'

export type RecommendationGarment = {
  id: string
  name: string
  category:
    | 'Shirts'
    | 'T-shirts'
    | 'Trousers'
    | 'Jeans'
    | 'Jackets'
    | 'Hoodies'
    | 'Sweaters'
    | 'Shoes'
    | 'Sneakers'
    | 'Accessories'
    | 'Ethnic wear'
    | 'Dresses'
    | 'Others'
  imageUrl: string
  primaryColor: string
  secondaryColors: string[]
  fabric: string
  season: string
  suitableSeasons: string[]
  formalityScore: number
  style: string
  suitableOccasions: string[]
  tags: string[]
}

export interface WearStat {
  count: number
  lastWornAt: Date | null
}

export type ColorHarmonyType =
  'neutral' | 'monochromatic' | 'analogous' | 'complementary' | 'triadic' | 'tonal'

export interface ColorHarmony {
  type: ColorHarmonyType
  explanation: string
  score: number
}

export interface OutfitCandidate {
  signature: string
  items: RecommendationGarment[]
  score: number
  colorHarmony: ColorHarmony
  occasionSuitability: string
  weatherSuitability: string
  stylingTips: string[]
}

const topCategories = new Set([
  'Shirts',
  'T-shirts',
  'Hoodies',
  'Sweaters',
  'Ethnic wear',
])
const bottomCategories = new Set(['Trousers', 'Jeans'])
const footwearCategories = new Set(['Shoes', 'Sneakers'])
const layerCategories = new Set(['Jackets', 'Hoodies', 'Sweaters'])
const rainSensitiveFabricPattern = /\b(suede|silk|velvet)\b/i
const breathableFabricPattern =
  /\b(cotton|linen|hemp|rayon|viscose|modal|lyocell|bamboo)\b/i
const insulatingFabricPattern = /\b(wool|fleece|down|cashmere|thermal)\b/i
const neutralColorPattern =
  /\b(black|white|grey|gray|charcoal|silver|ivory|cream|beige|tan|camel|brown|taupe|khaki)\b/
const colorHues: Array<{ hue: number; pattern: RegExp }> = [
  { hue: 0, pattern: /\b(red|crimson|scarlet|burgundy|maroon|wine|rose|pink)\b/ },
  { hue: 1, pattern: /\b(orange|rust|coral|copper|terracotta)\b/ },
  { hue: 2, pattern: /\b(yellow|gold|mustard)\b/ },
  { hue: 3, pattern: /\b(green|olive|mint|sage|teal)\b/ },
  { hue: 4, pattern: /\b(blue|navy|indigo|denim|cyan)\b/ },
  { hue: 5, pattern: /\b(purple|violet|lavender|lilac)\b/ },
]

const occasionAliases: Record<OutfitOccasion, string[]> = {
  College: ['college', 'school', 'university', 'campus', 'casual', 'everyday', 'weekend'],
  Office: ['office', 'work', 'business', 'businesscasual', 'formal'],
  Party: ['party', 'celebration', 'date', 'formal', 'casualouting'],
  Date: ['date', 'datenight', 'party', 'casualouting', 'formal'],
  Wedding: ['wedding', 'ceremony', 'ethnic', 'formal', 'party'],
  'Casual outing': ['casualouting', 'casual', 'everyday', 'weekend', 'travel', 'college'],
  Travel: ['travel', 'casualouting', 'everyday', 'weekend'],
  Gym: ['gym', 'workout', 'sport', 'sports', 'athletic', 'training'],
}

const targetFormality: Record<OutfitOccasion, number> = {
  College: 2,
  Office: 4,
  Party: 3,
  Date: 3,
  Wedding: 5,
  'Casual outing': 2,
  Travel: 2,
  Gym: 1,
}

const MAX_ROLE_ITEMS = 24
const MAX_RECOMMENDATIONS = 5

function normalize(value: string): string {
  return value.toLocaleLowerCase().replace(/[^a-z0-9]/g, '')
}

function getColorHue(color: string): number | null {
  const normalized = color.toLocaleLowerCase()
  return colorHues.find(({ pattern }) => pattern.test(normalized))?.hue ?? null
}

function colorName(color: string): string {
  return color.trim().toLocaleLowerCase()
}

function matchesPreferredColor(preferred: string, color: string): boolean {
  const preferredHue = getColorHue(preferred)
  const itemHue = getColorHue(color)
  if (preferredHue !== null && itemHue !== null) return preferredHue === itemHue
  if (normalize(preferred) === normalize(color)) return true
  return (
    neutralColorPattern.test(preferred.toLocaleLowerCase()) &&
    neutralColorPattern.test(color.toLocaleLowerCase())
  )
}

function circularDistance(first: number, second: number): number {
  const difference = Math.abs(first - second)
  return Math.min(difference, 6 - difference)
}

export function analyzeColorHarmony(
  garments: Array<Pick<RecommendationGarment, 'primaryColor' | 'secondaryColors'>>,
): ColorHarmony {
  const colorNames = [
    ...new Set(
      garments.flatMap((garment) =>
        [garment.primaryColor, ...garment.secondaryColors].map(colorName).filter(Boolean),
      ),
    ),
  ]
  const neutrals = colorNames.filter((color) => neutralColorPattern.test(color))
  const hues = [
    ...new Set(colorNames.map(getColorHue).filter((hue): hue is number => hue !== null)),
  ].sort((first, second) => first - second)
  const hasUnknown = colorNames.some(
    (color) => !neutralColorPattern.test(color) && getColorHue(color) === null,
  )

  if (hues.length === 0) {
    if (hasUnknown) {
      return {
        type: 'tonal',
        explanation:
          'Color details are incomplete, so keep any new accents neutral and understated.',
        score: 72,
      }
    }
    return {
      type: 'neutral',
      explanation:
        'A neutral palette keeps the outfit calm, versatile, and easy to wear.',
      score: 93,
    }
  }
  if (hues.length === 1 && neutrals.length > 0) {
    return {
      type: 'neutral',
      explanation:
        'Neutral pieces anchor the color accents for a balanced, versatile look.',
      score: 95,
    }
  }
  if (hues.length === 1) {
    return {
      type: 'monochromatic',
      explanation:
        'A monochromatic palette uses related shades for a considered, tonal look.',
      score: 94,
    }
  }
  if (
    hues.length === 3 &&
    hues.every((hue, index) => circularDistance(hue, hues[(index + 1) % 3]!) === 2)
  ) {
    return {
      type: 'triadic',
      explanation: 'Three evenly spaced color families create a lively triadic balance.',
      score: 92,
    }
  }

  const distances = hues.flatMap((hue, index) =>
    hues.slice(index + 1).map((otherHue) => circularDistance(hue, otherHue)),
  )
  const hueGaps = hues.map((hue, index) => {
    const nextHue = hues[(index + 1) % hues.length]! + (index === hues.length - 1 ? 6 : 0)
    return nextHue - hue
  })
  if (hues.length > 1 && 6 - Math.max(...hueGaps) <= 2) {
    return {
      type: 'analogous',
      explanation:
        'Neighboring color families create a smooth, naturally coordinated palette.',
      score: 93,
    }
  }
  if (distances.includes(3)) {
    return {
      type: 'complementary',
      explanation:
        'Complementary colors add contrast while keeping the outfit visually balanced.',
      score: 94,
    }
  }
  if (neutrals.length > 0 && !hasUnknown) {
    return {
      type: 'neutral',
      explanation:
        'Neutral accents soften the color contrast and make the palette easy to style.',
      score: 91,
    }
  }
  return {
    type: 'tonal',
    explanation:
      'The palette is varied but grounded; keep additional accessories understated.',
    score: 78,
  }
}

export function outfitSignature(
  garments: Array<Pick<RecommendationGarment, 'id'>>,
): string {
  return garments
    .map((garment) => garment.id)
    .sort((first, second) => first.localeCompare(second))
    .join(':')
}

function weatherSeason(temperatureC: number): string {
  if (temperatureC <= 10) return 'Winter'
  if (temperatureC >= 27) return 'Summer'
  if (temperatureC >= 20) return 'Spring'
  return 'Fall'
}

function matchesSeason(garment: RecommendationGarment, season: string): boolean {
  const seasons =
    garment.suitableSeasons.length > 0
      ? garment.suitableSeasons
      : garment.season
        ? [garment.season]
        : []
  return (
    seasons.length === 0 ||
    seasons.some(
      (value) =>
        normalize(value) === 'allseason' || normalize(value) === normalize(season),
    )
  )
}

function matchesOccasion(
  garment: RecommendationGarment,
  occasion: OutfitOccasion,
): boolean {
  if (garment.suitableOccasions.length === 0) return true
  const acceptedValues = new Set([
    normalize(occasion),
    ...occasionAliases[occasion].map(normalize),
  ])
  return garment.suitableOccasions.some((value) => acceptedValues.has(normalize(value)))
}

function isFormalityAppropriate(
  garment: RecommendationGarment,
  occasion: OutfitOccasion,
): boolean {
  if (occasion === 'Gym') {
    return (
      garment.formalityScore <= 3 &&
      !['formal', 'business casual'].includes(garment.style.toLocaleLowerCase())
    )
  }
  if (occasion === 'Wedding') return garment.formalityScore >= 3
  if (occasion === 'Office') {
    return (
      garment.formalityScore >= 2 &&
      !['sporty', 'streetwear'].includes(garment.style.toLocaleLowerCase())
    )
  }
  return true
}

function isWeatherAppropriate(
  garment: RecommendationGarment,
  request: OutfitGenerationInput,
): boolean {
  const season = weatherSeason(request.weather.temperatureC)
  if (!matchesSeason(garment, season)) return false
  const rainy =
    request.weather.rainProbability >= 75 ||
    /drizzle|rain|storm|thunder/i.test(request.weather.condition)
  const rainSensitiveFabric = rainSensitiveFabricPattern.test(garment.fabric.trim())
  const isWaterResistant = /waterproof|water-resistant|water resistant|rainproof/i.test(
    garment.tags.join(' '),
  )
  return !(rainy && rainSensitiveFabric && !isWaterResistant)
}

function warmthScore(
  garments: RecommendationGarment[],
  request: OutfitGenerationInput,
): number {
  const temperature = request.weather.temperatureC
  const hasLayer = garments.some((garment) => layerCategories.has(garment.category))
  const heavyLayer = garments.some(
    (garment) =>
      layerCategories.has(garment.category) &&
      /wool|fleece|heavy|thick/i.test(`${garment.fabric} ${garment.name}`),
  )
  let score = 0

  if (temperature <= 10) score += hasLayer ? 10 : -14
  else if (temperature <= 16) score += hasLayer ? 6 : -5
  else if (temperature >= 28) {
    score -= hasLayer ? 8 : 0
    const breathablePieces = garments.filter((garment) =>
      breathableFabricPattern.test(garment.fabric),
    ).length
    const insulatingPieces = garments.filter((garment) =>
      insulatingFabricPattern.test(garment.fabric),
    ).length
    score += Math.min(7, breathablePieces * 2) - Math.min(6, insulatingPieces * 2)
  }
  if (request.weather.humidity >= 80 && heavyLayer) score -= 4
  if (request.weather.rainProbability >= 60) {
    const waterResistant = garments.some((garment) =>
      /waterproof|water-resistant|water resistant|rainproof/i.test(
        garment.tags.join(' '),
      ),
    )
    score += waterResistant ? 4 : -1
  }
  return score
}

function wearUtility(
  garment: RecommendationGarment,
  wearStats: Map<string, WearStat>,
): number {
  const stat = wearStats.get(garment.id)
  if (!stat) return 7
  const countPenalty = Math.min(7, stat.count) * 0.8
  const daysSinceWorn = stat.lastWornAt
    ? (Date.now() - stat.lastWornAt.getTime()) / (24 * 60 * 60 * 1000)
    : Infinity
  const recencyPenalty =
    daysSinceWorn < 7 ? 5 : daysSinceWorn < 30 ? 3 : daysSinceWorn < 90 ? 1 : 0
  return Math.max(0, 7 - countPenalty - recencyPenalty)
}

function poolUtility(
  garment: RecommendationGarment,
  request: OutfitGenerationInput,
  wearStats: Map<string, WearStat>,
): number {
  const preferences = request.preferences
  const isFavorite = preferences.favoriteItemIds.includes(garment.id)
  const preferredStyle =
    preferences.preferredStyle?.toLocaleLowerCase() === garment.style.toLocaleLowerCase()
  const preferredColor = preferences.preferredColors.some((color) =>
    [garment.primaryColor, ...garment.secondaryColors].some((itemColor) =>
      matchesPreferredColor(color, itemColor),
    ),
  )
  return (
    wearUtility(garment, wearStats) +
    (isFavorite ? 20 : 0) +
    (preferredStyle ? 7 : 0) +
    (preferredColor ? 5 : 0)
  )
}

function sortedPool(
  garments: RecommendationGarment[],
  request: OutfitGenerationInput,
  wearStats: Map<string, WearStat>,
): RecommendationGarment[] {
  return [...garments]
    .sort(
      (first, second) =>
        poolUtility(second, request, wearStats) -
          poolUtility(first, request, wearStats) || first.id.localeCompare(second.id),
    )
    .slice(0, MAX_ROLE_ITEMS)
}

function buildSuitabilityText(
  garments: RecommendationGarment[],
  request: OutfitGenerationInput,
): { occasion: string; weather: string } {
  const occasionText = `Picked for ${request.occasion.toLocaleLowerCase()} with compatible formality and occasion tags.`
  const temperature = Math.round(request.weather.temperatureC)
  const rain = Math.round(request.weather.rainProbability)
  const hasLayer = garments.some((garment) => layerCategories.has(garment.category))
  let weatherText = `${temperature}°C, ${request.weather.condition.toLocaleLowerCase()}, ${rain}% rain probability.`

  if (temperature <= 16) {
    weatherText += hasLayer
      ? ' A warm layer is included for the cooler conditions.'
      : ' No warm layer is available in this outfit; add one if you feel cold.'
  } else if (temperature >= 28 && hasLayer) {
    weatherText += ' Consider leaving the extra layer off if the day feels hot.'
  }
  if (temperature >= 28) {
    const breathablePieces = garments.filter((garment) =>
      breathableFabricPattern.test(garment.fabric),
    ).length
    weatherText += breathablePieces
      ? ' Breathable fabrics are included for the warmer conditions.'
      : ' Fabric breathability is not recorded for these pieces.'
  }
  if (rain >= 60) {
    const waterResistant = garments.some((garment) =>
      /waterproof|water-resistant|water resistant|rainproof/i.test(
        garment.tags.join(' '),
      ),
    )
    weatherText += waterResistant
      ? ' A water-resistant item is included.'
      : ' No water-resistant details are recorded for these pieces.'
  }
  if (request.weather.humidity >= 80) {
    weatherText += ' Lightweight fabrics may feel more comfortable in high humidity.'
  }
  return { occasion: occasionText, weather: weatherText }
}

function scoreCandidate(
  garments: RecommendationGarment[],
  request: OutfitGenerationInput,
  wearStats: Map<string, WearStat>,
  recentlyRecommended: Set<string>,
  colorHarmony: ColorHarmony,
): number {
  const preferences = request.preferences
  const requestedFormality = preferences.formality ?? targetFormality[request.occasion]
  const formalityDifference =
    garments.reduce(
      (total, garment) => total + Math.abs(garment.formalityScore - requestedFormality),
      0,
    ) / garments.length
  const styleMatches = preferences.preferredStyle
    ? garments.filter(
        (garment) =>
          garment.style.toLocaleLowerCase() ===
          preferences.preferredStyle?.toLocaleLowerCase(),
      ).length
    : 0
  const favoriteMatches = garments.filter((garment) =>
    preferences.favoriteItemIds.includes(garment.id),
  ).length
  const preferredColorMatches = garments.filter((garment) =>
    preferences.preferredColors.some((color) =>
      [garment.primaryColor, ...garment.secondaryColors].some((itemColor) =>
        matchesPreferredColor(color, itemColor),
      ),
    ),
  ).length
  const averageWearUtility =
    garments.reduce((total, garment) => total + wearUtility(garment, wearStats), 0) /
    garments.length
  const repeatPenalty = recentlyRecommended.has(outfitSignature(garments)) ? 28 : 0
  const score =
    59 +
    Math.max(-7, 9 - formalityDifference * 5) +
    Math.max(-6, Math.min(8, warmthScore(garments, request))) +
    (colorHarmony.score - 75) * 0.2 +
    Math.min(9, favoriteMatches * 4) +
    Math.min(6, styleMatches * 2) +
    Math.min(4, preferredColorMatches * 2) +
    (averageWearUtility - 3.5) * 1.1 -
    repeatPenalty
  return Math.round(Math.max(0, Math.min(100, score)))
}

function fallbackStylingTips(
  garments: RecommendationGarment[],
  colorHarmony: ColorHarmony,
  request: OutfitGenerationInput,
): string[] {
  const tips = [colorHarmony.explanation]
  const layer = garments.find((garment) => layerCategories.has(garment.category))
  if (layer)
    tips.push(`Wear the ${layer.name.toLocaleLowerCase()} open for an easy extra layer.`)
  if (request.weather.rainProbability >= 50) {
    tips.push(
      'Keep a compact umbrella nearby and protect delicate fabrics from the rain.',
    )
  } else if (request.weather.temperatureC >= 28) {
    tips.push('Keep accessories light so the outfit stays comfortable in the heat.')
  } else {
    tips.push(
      'A simple accessory in one of the outfit’s neutral tones will finish the look.',
    )
  }
  return tips.slice(0, 3)
}

export function generateOutfitRecommendations(
  wardrobe: RecommendationGarment[],
  request: OutfitGenerationInput,
  wearStats: Map<string, WearStat>,
  recentlyRecommended: Set<string>,
  limit = MAX_RECOMMENDATIONS,
): OutfitCandidate[] {
  const eligible = wardrobe.filter(
    (garment) =>
      matchesOccasion(garment, request.occasion) &&
      isFormalityAppropriate(garment, request.occasion) &&
      isWeatherAppropriate(garment, request),
  )
  const tops = sortedPool(
    eligible.filter((garment) => topCategories.has(garment.category)),
    request,
    wearStats,
  )
  const bottoms = sortedPool(
    eligible.filter((garment) => bottomCategories.has(garment.category)),
    request,
    wearStats,
  )
  const dresses = sortedPool(
    eligible.filter((garment) => garment.category === 'Dresses'),
    request,
    wearStats,
  )
  const footwear = sortedPool(
    eligible.filter((garment) => footwearCategories.has(garment.category)),
    request,
    wearStats,
  )
  const layers = sortedPool(
    eligible.filter((garment) => layerCategories.has(garment.category)),
    request,
    wearStats,
  )
  const accessories = sortedPool(
    eligible.filter((garment) => garment.category === 'Accessories'),
    request,
    wearStats,
  ).slice(0, 2)
  const shouldLayer =
    request.weather.temperatureC <= 16 ||
    (request.weather.rainProbability >= 50 &&
      /drizzle|rain|storm|thunder/i.test(request.weather.condition))
  const layerChoices: Array<RecommendationGarment | undefined> = shouldLayer
    ? layers.length > 0
      ? [undefined, ...layers.slice(0, 2)]
      : [undefined]
    : [undefined]
  const accessoryChoices: Array<RecommendationGarment | undefined> = [
    undefined,
    ...accessories,
  ]
  const candidates = new Map<string, OutfitCandidate>()

  function addCandidate(base: RecommendationGarment[], layer?: RecommendationGarment) {
    for (const accessory of accessoryChoices) {
      const garments = [
        ...base,
        ...(layer ? [layer] : []),
        ...(accessory ? [accessory] : []),
      ]
      if (new Set(garments.map((garment) => garment.id)).size !== garments.length)
        continue
      const formalities = garments.map((garment) => garment.formalityScore)
      if (Math.max(...formalities) - Math.min(...formalities) > 2) continue

      const signature = outfitSignature(garments)
      if (candidates.has(signature)) continue
      const colorHarmony = analyzeColorHarmony(garments)
      const suitability = buildSuitabilityText(garments, request)
      candidates.set(signature, {
        signature,
        items: garments,
        score: scoreCandidate(
          garments,
          request,
          wearStats,
          recentlyRecommended,
          colorHarmony,
        ),
        colorHarmony,
        occasionSuitability: suitability.occasion,
        weatherSuitability: suitability.weather,
        stylingTips: fallbackStylingTips(garments, colorHarmony, request),
      })
    }
  }

  for (const top of tops) {
    for (const bottom of bottoms) {
      for (const shoe of footwear) {
        for (const layer of layerChoices) addCandidate([top, bottom, shoe], layer)
      }
    }
  }
  for (const dress of dresses) {
    for (const shoe of footwear) {
      for (const layer of layerChoices) addCandidate([dress, shoe], layer)
    }
  }

  return [...candidates.values()]
    .sort(
      (first, second) =>
        Number(recentlyRecommended.has(first.signature)) -
          Number(recentlyRecommended.has(second.signature)) ||
        second.score - first.score ||
        first.signature.localeCompare(second.signature),
    )
    .slice(0, Math.max(1, Math.min(limit, MAX_RECOMMENDATIONS)))
}
