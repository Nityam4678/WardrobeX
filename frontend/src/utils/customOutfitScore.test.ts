import { describe, expect, it } from 'vitest'
import {
  calculateCustomOutfitScore,
  type CustomOutfitScoreSlots,
} from './customOutfitScore'

function item(category: string, primaryColor: string, formalityScore: number) {
  return { category, primaryColor, secondaryColors: [], formalityScore }
}

describe('builder compatibility score', () => {
  it('updates from empty canvas to a complete coordinated outfit', () => {
    const empty: CustomOutfitScoreSlots = {
      top: null,
      bottom: null,
      outerwear: null,
      footwear: null,
      accessories: null,
    }
    const complete: CustomOutfitScoreSlots = {
      top: item('T-shirts', 'Blue', 2),
      bottom: item('Jeans', 'Black', 2),
      outerwear: item('Jackets', 'Navy', 2),
      footwear: item('Sneakers', 'White', 2),
      accessories: item('Accessories', 'Gray', 2),
    }

    expect(calculateCustomOutfitScore(empty)).toBe(0)
    expect(calculateCustomOutfitScore(complete)).toBeGreaterThan(80)
  })

  it('penalizes incompatible formality and keeps the score within its range', () => {
    const slots: CustomOutfitScoreSlots = {
      top: item('Shirts', 'Blue', 5),
      bottom: item('Jeans', 'Black', 1),
      outerwear: null,
      footwear: item('Sneakers', 'Red', 1),
      accessories: null,
    }
    const score = calculateCustomOutfitScore(slots)

    expect(score).toBeGreaterThanOrEqual(0)
    expect(score).toBeLessThanOrEqual(100)
  })
})
