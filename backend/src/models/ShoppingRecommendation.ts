import { model, Schema, Types, type HydratedDocument } from 'mongoose'
import type { AmazonCatalogProduct } from '../services/amazonCreators.js'
import type { MissingPieceSlot } from '../services/missingPieces.js'

export type ShoppingCatalogStatus =
  'ready' | 'not_configured' | 'no_results' | 'not_needed'
export type ShoppingSuggestionStatus =
  'closet_alternative' | 'shopping' | 'catalog_unavailable' | 'no_results'

export interface ShoppingSuggestionRecord {
  slot: MissingPieceSlot
  label: string
  searchTerms: string
  searchIndex: 'Apparel' | 'Shoes'
  suggestedColor: string
  suggestedStyle: string
  whyItMatches: string
  closetAlternativeCount: number
  status: ShoppingSuggestionStatus
  products: AmazonCatalogProduct[]
}

export interface ShoppingRecommendationRecord {
  userId: Types.ObjectId
  itemIds: Types.ObjectId[]
  brand?: string
  minPrice?: number
  maxPrice?: number
  catalogStatus: ShoppingCatalogStatus
  catalogMessage?: string
  suggestions: ShoppingSuggestionRecord[]
  expiresAt: Date
  createdAt?: Date
  updatedAt?: Date
}

export type ShoppingRecommendationDocument =
  HydratedDocument<ShoppingRecommendationRecord>

const productSchema = new Schema<AmazonCatalogProduct>(
  {
    id: { type: String, required: true },
    name: { type: String, required: true },
    brand: { type: String, required: true },
    imageUrl: { type: String, required: true },
    productUrl: { type: String, required: true },
    price: {
      amount: { type: Number, required: true },
      currency: { type: String, enum: ['INR'], required: true },
      displayAmount: { type: String, required: true },
    },
    availability: {
      type: String,
      enum: ['IN_STOCK', 'IN_STOCK_SCARCE', 'LEADTIME'],
      required: true,
    },
  },
  { _id: false },
)

const suggestionSchema = new Schema<ShoppingSuggestionRecord>(
  {
    slot: {
      type: String,
      enum: ['top', 'bottom', 'outerwear', 'footwear', 'accessories'],
      required: true,
    },
    label: { type: String, required: true },
    searchTerms: { type: String, required: true },
    searchIndex: { type: String, enum: ['Apparel', 'Shoes'], required: true },
    suggestedColor: { type: String, required: true },
    suggestedStyle: { type: String, required: true },
    whyItMatches: { type: String, required: true },
    closetAlternativeCount: { type: Number, min: 0, required: true },
    status: {
      type: String,
      enum: ['closet_alternative', 'shopping', 'catalog_unavailable', 'no_results'],
      required: true,
    },
    products: { type: [productSchema], default: [] },
  },
  { _id: false },
)

const shoppingRecommendationSchema = new Schema<ShoppingRecommendationRecord>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    itemIds: { type: [Schema.Types.ObjectId], ref: 'ClothingItem', required: true },
    brand: { type: String, trim: true },
    minPrice: { type: Number, min: 0 },
    maxPrice: { type: Number, min: 0 },
    catalogStatus: {
      type: String,
      enum: ['ready', 'not_configured', 'no_results', 'not_needed'],
      required: true,
    },
    catalogMessage: { type: String, trim: true },
    suggestions: { type: [suggestionSchema], default: [] },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true },
)

shoppingRecommendationSchema.index({ userId: 1, createdAt: -1 })
shoppingRecommendationSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 })

export const ShoppingRecommendation = model<ShoppingRecommendationRecord>(
  'ShoppingRecommendation',
  shoppingRecommendationSchema,
)
