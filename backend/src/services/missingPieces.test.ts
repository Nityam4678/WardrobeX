import { describe, expect, it } from 'vitest'
import { analyzeMissingPieces } from './missingPieces.js'

const shirt = {
  id: 'shirt-1',
  name: 'Red cotton shirt',
  category: 'Shirts',
  primaryColor: 'Red',
  secondaryColors: [],
  style: 'Smart casual',
}

const trousers = {
  id: 'trousers-1',
  name: 'Black trousers',
  category: 'Trousers',
  primaryColor: 'Black',
  secondaryColors: [],
  style: 'Smart casual',
}

describe('missing outfit pieces', () => {
  it('finds incomplete outfit slots and offers a closet alternative before shopping', () => {
    const result = analyzeMissingPieces([shirt, trousers], { Shoes: 2, Jackets: 1 })

    expect(
      result.map(({ slot, closetAlternativeCount }) => [slot, closetAlternativeCount]),
    ).toEqual([
      ['footwear', 2],
      ['outerwear', 1],
      ['accessories', 0],
    ])
    expect(result[0]?.suggestedColor).toBe('Green')
    expect(result[0]?.suggestedStyle).toBe('Smart casual')
  })

  it('treats a dress as a complete top-and-bottom piece and uses neutral suggestions for mixed palettes', () => {
    const result = analyzeMissingPieces(
      [
        {
          ...shirt,
          id: 'dress-1',
          name: 'Blue dress',
          category: 'Dresses',
          primaryColor: 'Blue',
        },
        { ...trousers, id: 'belt-1', category: 'Accessories', name: 'Tan belt' },
      ],
      {},
    )

    expect(result.map(({ slot }) => slot)).toEqual(['footwear', 'outerwear'])
    expect(result[0]?.suggestedColor).toBe('Orange')
  })

  it('avoids suggesting categories already included in the outfit', () => {
    const result = analyzeMissingPieces([
      shirt,
      trousers,
      {
        ...trousers,
        id: 'shoes-1',
        name: 'Brown shoes',
        category: 'Shoes',
        primaryColor: 'Brown',
      },
      {
        ...trousers,
        id: 'jacket-1',
        name: 'Navy jacket',
        category: 'Jackets',
        primaryColor: 'Navy',
      },
      {
        ...trousers,
        id: 'watch-1',
        name: 'Silver watch',
        category: 'Accessories',
        primaryColor: 'Silver',
      },
    ])

    expect(result).toEqual([])
  })
})
