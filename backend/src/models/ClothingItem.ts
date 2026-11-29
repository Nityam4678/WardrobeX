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
  originalImagePublicId?: string
  sourceAnalysisId?: Types.ObjectId | null
  primaryColor: string
  secondaryColors: string[]
  fabric: string
  pattern: string
  season: (typeof clothingSeasons)[number]
  suitableSeasons: string[]
  formality: string
  formalityScore: number
  style: string
  suitableOccasions: string[]
  description: string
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
    originalImagePublicId: { type: String, select: false },
    sourceAnalysisId: {
      type: Schema.Types.ObjectId,
      ref: 'ClothingAnalysis',
      select: false,
    },
    primaryColor: { type: String, required: true, trim: true, maxlength: 40 },
    secondaryColors: { type: [String], default: [] },
    fabric: { type: String, trim: true, default: '', maxlength: 60 },
    pattern: { type: String, trim: true, default: '', maxlength: 60 },
    season: { type: String, enum: clothingSeasons, default: 'All season' },
    suitableSeasons: { type: [String], default: [] },
    formality: { type: String, trim: true, default: 'Casual', maxlength: 40 },
    formalityScore: { type: Number, min: 1, max: 5, default: 2 },
    style: { type: String, trim: true, default: 'Casual', maxlength: 40 },
    suitableOccasions: { type: [String], default: [] },
    description: { type: String, trim: true, default: '', maxlength: 240 },
    tags: { type: [String], default: [] },
  },
  { timestamps: true },
)

clothingItemSchema.index({ userId: 1, createdAt: -1 })
clothingItemSchema.index({ userId: 1, category: 1 })
clothingItemSchema.index({ userId: 1, season: 1, createdAt: -1 })
clothingItemSchema.index({ userId: 1, suitableOccasions: 1 })
clothingItemSchema.index({ sourceAnalysisId: 1 }, { unique: true, sparse: true })

export const ClothingItem = model<ClothingItemRecord>('ClothingItem', clothingItemSchema)
