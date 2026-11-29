import { describe, expect, it } from 'vitest'
import {
  calculateWardrobeUtilization,
  mergeItemUsage,
  type ItemUsageCount,
} from './analytics.js'

describe('wardrobe analytics calculations', () => {
  it('calculates utilization by distinct worn wardrobe items, not wear events', () => {
    expect(
      calculateWardrobeUtilization(
        5,
        [
          { itemId: 'item-1', wearCount: 3, lastWornAt: new Date() },
          { itemId: 'item-2', wearCount: 1, lastWornAt: new Date() },
          { itemId: 'removed-item', wearCount: 7, lastWornAt: new Date() },
        ],
        ['item-1', 'item-2'],
      ),
    ).toBe(40)
    expect(calculateWardrobeUtilization(0, [])).toBe(0)
  })

  it('merges wear logs with legacy recommendation wear dates that have no matching logs', () => {
    const stored: ItemUsageCount[] = [
      { itemId: 'item-1', wearCount: 2, lastWornAt: new Date('2026-11-20T00:00:00Z') },
    ]
    const legacy: ItemUsageCount[] = [
      { itemId: 'item-1', wearCount: 1, lastWornAt: new Date('2026-11-10T00:00:00Z') },
      { itemId: 'item-2', wearCount: 1, lastWornAt: new Date('2026-11-15T00:00:00Z') },
    ]

    expect(mergeItemUsage(stored, legacy)).toEqual([
      { itemId: 'item-1', wearCount: 3, lastWornAt: new Date('2026-11-20T00:00:00Z') },
      { itemId: 'item-2', wearCount: 1, lastWornAt: new Date('2026-11-15T00:00:00Z') },
    ])
  })
})
