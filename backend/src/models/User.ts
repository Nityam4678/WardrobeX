import { model, Schema, type HydratedDocument } from 'mongoose'

export interface UserRecord {
  name: string
  email: string
  passwordHash: string
  refreshTokenHash: string | null
  refreshTokenExpiresAt: Date | null
  passwordResetTokenHash: string | null
  passwordResetExpiresAt: Date | null
  sessionVersion: number
  createdAt?: Date
  updatedAt?: Date
}

export type UserDocument = HydratedDocument<UserRecord>

const userSchema = new Schema<UserRecord>(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 254,
    },
    passwordHash: { type: String, required: true, select: false },
    refreshTokenHash: { type: String, default: null, select: false },
    refreshTokenExpiresAt: { type: Date, default: null, select: false },
    passwordResetTokenHash: { type: String, default: null, select: false },
    passwordResetExpiresAt: { type: Date, default: null, select: false },
    sessionVersion: { type: Number, default: 0 },
  },
  { timestamps: true },
)

export const User = model<UserRecord>('User', userSchema)
