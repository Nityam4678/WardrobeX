import { customOutfitSlotNames, type CustomOutfitSlotName } from '../services/outfits'

export interface CustomOutfitScoreGarment {
  category: string
  primaryColor: string
  secondaryColors: string[]
  formalityScore: number
}

export type CustomOutfitScoreSlots = Record<
  CustomOutfitSlotName,
  CustomOutfitScoreGarment | null
>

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

function getColorHue(color: string): number | null {
  return (
    colorHues.find(({ pattern }) => pattern.test(color.toLocaleLowerCase()))?.hue ?? null
  )
}

function circularDistance(first: number, second: number): number {
  const difference = Math.abs(first - second)
  return Math.min(difference, 6 - difference)
}

function getColorHarmonyScore(garments: CustomOutfitScoreGarment[]): number {
  const colors = [
    ...new Set(
      garments.flatMap((garment) =>
        [garment.primaryColor, ...garment.secondaryColors]
          .map((color) => color.trim().toLocaleLowerCase())
          .filter(Boolean),
      ),
    ),
  ]
  const neutrals = colors.filter((color) => neutralColorPattern.test(color))
  const hues = [
    ...new Set(colors.map(getColorHue).filter((hue): hue is number => hue !== null)),
  ].sort((first, second) => first - second)
  const hasUnknown = colors.some(
    (color) => !neutralColorPattern.test(color) && getColorHue(color) === null,
  )

  if (hues.length === 0) return hasUnknown ? 72 : 93
  if (hues.length === 1) return neutrals.length > 0 ? 95 : 94
  if (
    hues.length === 3 &&
    hues.every((hue, index) => circularDistance(hue, hues[(index + 1) % 3]!) === 2)
  ) {
    return 92
  }
  const hueGaps = hues.map((hue, index) => {
    const nextHue = hues[(index + 1) % hues.length]! + (index === hues.length - 1 ? 6 : 0)
    return nextHue - hue
  })
  if (6 - Math.max(...hueGaps) <= 2) return 93
  if (
    hues.some((hue) => hues.some((otherHue) => circularDistance(hue, otherHue) === 3))
  ) {
    return 94
  }
  if (neutrals.length > 0 && !hasUnknown) return 91
  return 78
}

export function calculateCustomOutfitScore(slots: CustomOutfitScoreSlots): number {
  const garments = customOutfitSlotNames.flatMap((slot) =>
    slots[slot] ? [slots[slot]] : [],
  )
  if (garments.length === 0) return 0

  const hasCorePieces = Boolean(
    slots.top && (slots.bottom || slots.top.category === 'Dresses') && slots.footwear,
  )
  const formalityValues = garments.map((garment) => garment.formalityScore)
  const formalitySpread = Math.max(...formalityValues) - Math.min(...formalityValues)
  const coverageScore = Math.round((garments.length / 5) * 55)
  const completenessBonus = hasCorePieces ? 25 : 0
  const colorScore = Math.round((getColorHarmonyScore(garments) - 70) * 0.2)
  const formalityScore = Math.max(0, 8 - formalitySpread * 2)
  const mismatchPenalty = Math.max(0, formalitySpread - 2) * 4

  return Math.max(
    0,
    Math.min(
      100,
      Math.round(
        coverageScore + completenessBonus + colorScore + formalityScore - mismatchPenalty,
      ),
    ),
  )
}
