import type { ClothingItemRecord } from '../models/ClothingItem.js'

export type MissingPieceSlot = 'top' | 'bottom' | 'outerwear' | 'footwear' | 'accessories'

export interface MissingPieceWardrobeItem {
  id: string
  name: string
  category: ClothingItemRecord['category']
  primaryColor: string
  secondaryColors: string[]
  style: string
}

export interface MissingPieceSuggestion {
  slot: MissingPieceSlot
  label: string
  searchTerms: string
  searchIndex: 'Apparel' | 'Shoes'
  suggestedColor: string
  suggestedStyle: string
  whyItMatches: string
  closetAlternativeCount: number
}

const slotCategories: Record<
  MissingPieceSlot,
  ReadonlySet<ClothingItemRecord['category']>
> = {
  top: new Set(['Shirts', 'T-shirts', 'Hoodies', 'Sweaters', 'Ethnic wear', 'Dresses']),
  bottom: new Set(['Trousers', 'Jeans', 'Ethnic wear']),
  outerwear: new Set(['Jackets', 'Hoodies', 'Sweaters']),
  footwear: new Set(['Shoes', 'Sneakers']),
  accessories: new Set(['Accessories']),
}

const topCategories: ReadonlySet<ClothingItemRecord['category']> = new Set([
  'Shirts',
  'T-shirts',
  'Hoodies',
  'Sweaters',
  'Ethnic wear',
  'Dresses',
])
const bottomCategories: ReadonlySet<ClothingItemRecord['category']> = new Set([
  'Trousers',
  'Jeans',
  'Ethnic wear',
])

const slotDetails: Record<
  MissingPieceSlot,
  { label: string; keyword: string; searchIndex: 'Apparel' | 'Shoes' }
> = {
  top: { label: 'Top', keyword: 'shirt', searchIndex: 'Apparel' },
  bottom: { label: 'Bottom', keyword: 'trousers', searchIndex: 'Apparel' },
  outerwear: { label: 'Outerwear', keyword: 'jacket', searchIndex: 'Apparel' },
  footwear: { label: 'Footwear', keyword: 'shoes', searchIndex: 'Shoes' },
  accessories: { label: 'Accessory', keyword: 'accessory', searchIndex: 'Apparel' },
}

const slotOrder: MissingPieceSlot[] = [
  'top',
  'bottom',
  'footwear',
  'outerwear',
  'accessories',
]

const colorHues: Array<{ hue: number; pattern: RegExp; complement: string }> = [
  {
    hue: 0,
    pattern: /\b(red|crimson|scarlet|burgundy|maroon|wine|rose|pink)\b/i,
    complement: 'Green',
  },
  { hue: 1, pattern: /\b(orange|rust|coral|copper|terracotta)\b/i, complement: 'Blue' },
  { hue: 2, pattern: /\b(yellow|gold|mustard)\b/i, complement: 'Purple' },
  { hue: 3, pattern: /\b(green|olive|mint|sage|teal)\b/i, complement: 'Red' },
  { hue: 4, pattern: /\b(blue|navy|indigo|denim|cyan)\b/i, complement: 'Orange' },
  { hue: 5, pattern: /\b(purple|violet|lavender|lilac)\b/i, complement: 'Yellow' },
]

const neutralColorPattern =
  /\b(black|white|grey|gray|charcoal|silver|ivory|cream|beige|tan|camel|brown|taupe|khaki)\b/i

function suggestedColor(items: MissingPieceWardrobeItem[]): string {
  const colors = items
    .flatMap((item) => [item.primaryColor, ...item.secondaryColors])
    .filter(Boolean)
  const hues = new Set(
    colors.flatMap((color) => {
      const match = colorHues.find(({ pattern }) => pattern.test(color))
      return match ? [match.hue] : []
    }),
  )

  if (hues.size === 1) {
    const hue = [...hues][0]
    const color = colorHues.find((entry) => entry.hue === hue)
    if (!color) throw new Error('Missing color harmony mapping.')
    return color.complement
  }
  if (hues.size > 1 || colors.some((color) => !neutralColorPattern.test(color))) {
    return 'Black'
  }
  return 'Navy'
}

function suggestedStyle(items: MissingPieceWardrobeItem[]): string {
  const styles = new Map<string, { label: string; count: number }>()
  for (const item of items) {
    const label = item.style.trim()
    if (!label || label.toLocaleLowerCase() === 'other') continue
    const key = label.toLocaleLowerCase()
    const existing = styles.get(key)
    styles.set(key, { label, count: (existing?.count ?? 0) + 1 })
  }

  const ranked = [...styles.values()].sort(
    (first, second) =>
      second.count - first.count || first.label.localeCompare(second.label),
  )
  return ranked.length > 0 && (ranked[1]?.count ?? 0) < ranked[0]!.count
    ? ranked[0]!.label
    : 'Versatile'
}

export function analyzeMissingPieces(
  selectedItems: MissingPieceWardrobeItem[],
  closetCategoryCounts: Partial<Record<ClothingItemRecord['category'], number>> = {},
): MissingPieceSuggestion[] {
  const selectedCategories = new Set(selectedItems.map((item) => item.category))
  const hasDress = selectedCategories.has('Dresses')
  const includedSlots = new Set<MissingPieceSlot>()

  if (
    hasDress ||
    [...topCategories].some((category) => selectedCategories.has(category))
  ) {
    includedSlots.add('top')
  }
  if (
    hasDress ||
    [...bottomCategories].some((category) => selectedCategories.has(category))
  ) {
    includedSlots.add('bottom')
  }
  for (const slot of ['outerwear', 'footwear', 'accessories'] as const) {
    if ([...slotCategories[slot]].some((category) => selectedCategories.has(category))) {
      includedSlots.add(slot)
    }
  }

  const color = suggestedColor(selectedItems)
  const style = suggestedStyle(selectedItems)
  const outfitNames = selectedItems.map((item) => item.name).slice(0, 3)
  const outfitDescription =
    outfitNames.length > 0 ? outfitNames.join(', ') : 'your selected outfit'

  return slotOrder
    .filter((slot) => !includedSlots.has(slot))
    .map((slot) => {
      const details = slotDetails[slot]
      const relatedCategories = slotCategories[slot]
      const closetAlternativeCount = [...relatedCategories].reduce(
        (total, category) => total + (closetCategoryCounts[category] ?? 0),
        0,
      )
      const searchTerms = [color, style, details.keyword]
        .filter((value) => value && value !== 'Versatile')
        .join(' ')

      return {
        slot,
        label: details.label,
        searchTerms,
        searchIndex: details.searchIndex,
        suggestedColor: color,
        suggestedStyle: style,
        whyItMatches: `A ${color.toLocaleLowerCase()} accent in a ${style.toLocaleLowerCase()} look can complete the ${details.label.toLocaleLowerCase()} gap around ${outfitDescription}.`,
        closetAlternativeCount,
      }
    })
}
