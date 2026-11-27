import { model, Schema, Types, type HydratedDocument } from 'mongoose'

export const clothingCategories = [
  'Shirts',
  'T-shirts',
  'Trousers',
  'Jeans',
  'Jackets',
  'Hoodies',
  'Sweaters',
  'Shoes',
  'Sneakers',
  'Accessories',
  'Ethnic wear',
  'Dresses',
  'Others',
] as const

export const clothingSeasons = [
  'All season',
  'Spring',
  'Summer',
  'Fall',
  'Winter',
] as const

export interface ClothingItemRecord {
  userId: Types.ObjectId
  name: string
  category: (typeof clothingCategories)[number]
  subCategory: string
  imageUrl: string
  originalImageUrl: string
  imagePublicId: string
  primaryColor: string
  secondaryColors: string[]
  fabric: string
  pattern: string
  season: (typeof clothingSeasons)[number]
  formality: string
  suitableOccasions: string[]
  tags: string[]
  createdAt?: Date
  updatedAt?: Date
}

export type ClothingItemDocument = HydratedDocument<ClothingItemRecord>

const clothingItemSchema = new Schema<ClothingItemRecord>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    name: { type: String, required: true, trim: true, maxlength: 100 },
    category: { type: String, enum: clothingCategories, required: true },
    subCategory: { type: String, trim: true, default: '', maxlength: 60 },
    imageUrl: { type: String, required: true },
    originalImageUrl: { type: String, required: true },
    imagePublicId: { type: String, required: true, select: false },
    primaryColor: { type: String, required: true, trim: true, maxlength: 40 },
    secondaryColors: { type: [String], default: [] },
    fabric: { type: String, trim: true, default: '', maxlength: 60 },
    pattern: { type: String, trim: true, default: '', maxlength: 60 },
    season: { type: String, enum: clothingSeasons, default: 'All season' },
    formality: { type: String, trim: true, default: 'Casual', maxlength: 40 },
    suitableOccasions: { type: [String], default: [] },
    tags: { type: [String], default: [] },
  },
  { timestamps: true },
)

clothingItemSchema.index({ userId: 1, createdAt: -1 })
clothingItemSchema.index({ userId: 1, category: 1 })

export const ClothingItem = model<ClothingItemRecord>('ClothingItem', clothingItemSchema)
