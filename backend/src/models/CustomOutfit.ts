import { model, Schema, Types, type HydratedDocument } from 'mongoose'

export const customOutfitSlotNames = [
  'top',
  'bottom',
  'outerwear',
  'footwear',
  'accessories',
] as const

export type CustomOutfitSlotName = (typeof customOutfitSlotNames)[number]

export interface CustomOutfitSlots {
  top: Types.ObjectId | null
  bottom: Types.ObjectId | null
  outerwear: Types.ObjectId | null
  footwear: Types.ObjectId | null
  accessories: Types.ObjectId | null
}

export interface CustomOutfitRecord {
  userId: Types.ObjectId
  name: string
  slots: CustomOutfitSlots
  score: number
  isFavorite: boolean
  createdAt?: Date
  updatedAt?: Date
}

export type CustomOutfitDocument = HydratedDocument<CustomOutfitRecord>

const slotsSchema = new Schema<CustomOutfitSlots>(
  {
    top: { type: Schema.Types.ObjectId, ref: 'ClothingItem', default: null },
    bottom: { type: Schema.Types.ObjectId, ref: 'ClothingItem', default: null },
    outerwear: { type: Schema.Types.ObjectId, ref: 'ClothingItem', default: null },
    footwear: { type: Schema.Types.ObjectId, ref: 'ClothingItem', default: null },
    accessories: { type: Schema.Types.ObjectId, ref: 'ClothingItem', default: null },
  },
  { _id: false },
)

const customOutfitSchema = new Schema<CustomOutfitRecord>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    name: { type: String, trim: true, required: true, maxlength: 60 },
    slots: { type: slotsSchema, required: true },
    score: { type: Number, min: 0, max: 100, required: true },
    isFavorite: { type: Boolean, default: false },
  },
  { timestamps: true },
)

customOutfitSchema.index({ userId: 1, updatedAt: -1 })
customOutfitSchema.index({ userId: 1, isFavorite: 1, updatedAt: -1 })

export const CustomOutfit = model<CustomOutfitRecord>('CustomOutfit', customOutfitSchema)
