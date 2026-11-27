import { model, Schema, Types, type HydratedDocument } from 'mongoose'
import type { ClothingRecognition } from '../validators/clothingRecognition.validators.js'

export interface ClothingAnalysisRecord {
  userId: Types.ObjectId
  imageHash: string
  originalImageUrl: string
  originalImagePublicId: string
  processedImageUrl: string
  processedImagePublicId: string
  attributes: ClothingRecognition
  expiresAt: Date
  savedItemId: Types.ObjectId | null
  createdAt?: Date
  updatedAt?: Date
}

export type ClothingAnalysisDocument = HydratedDocument<ClothingAnalysisRecord>

const clothingAnalysisSchema = new Schema<ClothingAnalysisRecord>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    imageHash: { type: String, required: true },
    originalImageUrl: { type: String, required: true },
    originalImagePublicId: { type: String, required: true },
    processedImageUrl: { type: String, required: true },
    processedImagePublicId: { type: String, required: true },
    attributes: { type: Schema.Types.Mixed, required: true },
    expiresAt: { type: Date, required: true },
    savedItemId: {
      type: Schema.Types.ObjectId,
      ref: 'ClothingItem',
      default: null,
    },
  },
  { timestamps: true },
)

clothingAnalysisSchema.index({ userId: 1, imageHash: 1 }, { unique: true })
clothingAnalysisSchema.index({ expiresAt: 1 })

export const ClothingAnalysis = model<ClothingAnalysisRecord>(
  'ClothingAnalysis',
  clothingAnalysisSchema,
)
