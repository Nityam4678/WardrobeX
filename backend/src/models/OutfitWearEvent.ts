import { model, Schema, Types, type HydratedDocument } from 'mongoose'
import { outfitOccasions, type OutfitOccasion } from '../validators/outfit.validators.js'

export const outfitWearSources = ['recommendation', 'custom'] as const
export type OutfitWearSource = (typeof outfitWearSources)[number]

export interface OutfitWearEventRecord {
  userId: Types.ObjectId
  outfitType: OutfitWearSource
  outfitId: Types.ObjectId
  outfitName: string
  itemIds: Types.ObjectId[]
  occasion: OutfitOccasion
  wornAt: Date
  createdAt?: Date
}

export type OutfitWearEventDocument = HydratedDocument<OutfitWearEventRecord>

const outfitWearEventSchema = new Schema<OutfitWearEventRecord>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    outfitType: { type: String, enum: outfitWearSources, required: true },
    outfitId: { type: Schema.Types.ObjectId, required: true },
    outfitName: { type: String, required: true, trim: true, maxlength: 100 },
    itemIds: [{ type: Schema.Types.ObjectId, ref: 'ClothingItem', required: true }],
    occasion: { type: String, enum: outfitOccasions, required: true },
    wornAt: { type: Date, required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
)

outfitWearEventSchema.index({ userId: 1, wornAt: -1 })
outfitWearEventSchema.index({ userId: 1, itemIds: 1, wornAt: -1 })
outfitWearEventSchema.index({ userId: 1, outfitType: 1, outfitId: 1, wornAt: -1 })

export const OutfitWearEvent = model<OutfitWearEventRecord>(
  'OutfitWearEvent',
  outfitWearEventSchema,
)
