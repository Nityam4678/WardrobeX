import { analyzeColorHarmony } from './outfitRecommendations.js'

export interface CustomOutfitScoreGarment {
  category: string
  primaryColor: string
  secondaryColors: string[]
  formalityScore: number
}

export interface CustomOutfitScoreSlots {
  top: CustomOutfitScoreGarment | null
  bottom: CustomOutfitScoreGarment | null
  outerwear: CustomOutfitScoreGarment | null
  footwear: CustomOutfitScoreGarment | null
  accessories: CustomOutfitScoreGarment | null
}

export function calculateCustomOutfitScore(slots: CustomOutfitScoreSlots): number {
  const garments = Object.values(slots).filter(
    (garment): garment is CustomOutfitScoreGarment => garment !== null,
  )
  if (garments.length === 0) return 0

  const isDress = slots.top?.category === 'Dresses'
  const hasCorePieces = Boolean(slots.top && (slots.bottom || isDress) && slots.footwear)
  const formalityValues = garments.map((garment) => garment.formalityScore)
  const formalitySpread = Math.max(...formalityValues) - Math.min(...formalityValues)
  const colorHarmony = analyzeColorHarmony(garments)
  const coverageScore = Math.round((garments.length / 5) * 55)
  const completenessBonus = hasCorePieces ? 25 : 0
  const colorScore = Math.round((colorHarmony.score - 70) * 0.2)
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
