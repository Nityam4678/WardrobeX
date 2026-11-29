import { model, Schema, Types, type HydratedDocument } from 'mongoose'
import type { OutfitOccasion } from '../validators/outfit.validators.js'
import type { ColorHarmonyType } from '../services/outfitRecommendations.js'

export interface OutfitItemSnapshot {
  itemId: Types.ObjectId
  name: string
  category: string
  imageUrl: string
  primaryColor: string
  style: string
  formalityScore: number
}

export interface OutfitRecommendationRecord {
  userId: Types.ObjectId
  occasion: OutfitOccasion
  weather: {
    temperatureC: number
    rainProbability: number
    humidity: number
    condition: string
  }
  preferences: {
    preferredColors: string[]
    preferredStyle?: string
    formality?: number
    favoriteItemIds: Types.ObjectId[]
  }
  items: OutfitItemSnapshot[]
  signature: string
  score: number
  colorHarmony: {
    type: ColorHarmonyType
    explanation: string
  }
  occasionSuitability: string
  weatherSuitability: string
  stylingTips: string[]
  stylingTipsSource: 'ai' | 'rules'
  isFavorite: boolean
  wornAt: Date | null
  createdAt?: Date
  updatedAt?: Date
}

export type OutfitRecommendationDocument = HydratedDocument<OutfitRecommendationRecord>

const itemSnapshotSchema = new Schema<OutfitItemSnapshot>(
  {
    itemId: { type: Schema.Types.ObjectId, ref: 'ClothingItem', required: true },
    name: { type: String, required: true },
    category: { type: String, required: true },
    imageUrl: { type: String, required: true },
    primaryColor: { type: String, required: true },
    style: { type: String, required: true },
    formalityScore: { type: Number, required: true, min: 1, max: 5 },
  },
  { _id: false },
)

const outfitRecommendationSchema = new Schema<OutfitRecommendationRecord>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    occasion: { type: String, required: true },
    weather: {
      temperatureC: { type: Number, required: true },
      rainProbability: { type: Number, required: true },
      humidity: { type: Number, required: true },
      condition: { type: String, required: true },
    },
    preferences: {
      preferredColors: { type: [String], default: [] },
      preferredStyle: { type: String },
      formality: { type: Number, min: 1, max: 5 },
      favoriteItemIds: [{ type: Schema.Types.ObjectId, ref: 'ClothingItem' }],
    },
    items: { type: [itemSnapshotSchema], required: true },
    signature: { type: String, required: true },
    score: { type: Number, required: true, min: 0, max: 100 },
    colorHarmony: {
      type: {
        type: String,
        enum: [
          'neutral',
          'monochromatic',
          'analogous',
          'complementary',
          'triadic',
          'tonal',
        ],
        required: true,
      },
      explanation: { type: String, required: true },
    },
    occasionSuitability: { type: String, required: true },
    weatherSuitability: { type: String, required: true },
    stylingTips: { type: [String], required: true },
    stylingTipsSource: { type: String, enum: ['ai', 'rules'], required: true },
    isFavorite: { type: Boolean, default: false },
    wornAt: { type: Date, default: null },
  },
  { timestamps: true },
)

outfitRecommendationSchema.index({ userId: 1, createdAt: -1 })
outfitRecommendationSchema.index({ userId: 1, wornAt: 1 })
outfitRecommendationSchema.index({ userId: 1, isFavorite: 1, createdAt: -1 })

export const OutfitRecommendation = model<OutfitRecommendationRecord>(
  'OutfitRecommendation',
  outfitRecommendationSchema,
)
