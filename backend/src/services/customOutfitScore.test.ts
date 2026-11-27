import { describe, expect, it } from 'vitest'
import {
  calculateCustomOutfitScore,
  type CustomOutfitScoreSlots,
} from './customOutfitScore.js'

function item(
  category: string,
  primaryColor: string,
  formalityScore: number,
  secondaryColors: string[] = [],
) {
  return { category, primaryColor, secondaryColors, formalityScore }
}

describe('custom outfit compatibility scoring', () => {
  it('scores an empty canvas at zero and a complete balanced outfit higher', () => {
    const emptySlots: CustomOutfitScoreSlots = {
      top: null,
      bottom: null,
      outerwear: null,
      footwear: null,
      accessories: null,
    }
    const completeSlots: CustomOutfitScoreSlots = {
      top: item('T-shirts', 'Blue', 2),
      bottom: item('Jeans', 'Black', 2),
      outerwear: item('Jackets', 'Navy', 2),
      footwear: item('Sneakers', 'White', 2),
      accessories: item('Accessories', 'Gray', 2),
    }

    expect(calculateCustomOutfitScore(emptySlots)).toBe(0)
    expect(calculateCustomOutfitScore(completeSlots)).toBeGreaterThan(80)
    expect(calculateCustomOutfitScore(completeSlots)).toBeLessThanOrEqual(100)
  })

  it('rewards color harmony and penalizes formality gaps', () => {
    const harmonious: CustomOutfitScoreSlots = {
      top: item('Shirts', 'Blue', 2),
      bottom: item('Jeans', 'Black', 2),
      outerwear: null,
      footwear: item('Sneakers', 'White', 2),
      accessories: null,
    }
    const mismatched: CustomOutfitScoreSlots = {
      ...harmonious,
      top: item('Shirts', 'Blue', 5),
      bottom: item('Jeans', 'Black', 1),
      footwear: item('Shoes', 'Red', 1),
    }

    expect(calculateCustomOutfitScore(harmonious)).toBeGreaterThan(
      calculateCustomOutfitScore(mismatched),
    )
  })
})
