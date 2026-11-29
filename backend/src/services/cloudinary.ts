import { v2 as cloudinary } from 'cloudinary'
import { cloudinaryConfigured, env } from '../config/env.js'
import { AppError } from '../utils/AppError.js'

if (cloudinaryConfigured) {
  cloudinary.config({
    cloud_name: env.CLOUDINARY_CLOUD_NAME,
    api_key: env.CLOUDINARY_API_KEY,
    api_secret: env.CLOUDINARY_API_SECRET,
    secure: true,
  })
}

export interface StoredClothingImage {
  imageUrl: string
  originalImageUrl: string
  publicId: string
}

async function uploadImageBuffer(
  buffer: Buffer,
  format?: 'png',
): Promise<StoredClothingImage> {
  if (!cloudinaryConfigured) {
    throw new AppError(503, 'Image storage is unavailable. Configure Cloudinary first.')
  }

  const uploaded = await new Promise<{
    public_id: string
    secure_url: string
  }>((resolve, reject) => {
    cloudinary.uploader
      .upload_stream(
        {
          folder: 'wardrobex/closet',
          resource_type: 'image',
          ...(format ? { format } : {}),
        },
        (error, result) => {
          if (error) {
            reject(new AppError(502, 'The clothing image could not be uploaded.'))
            return
          }
          if (!result) {
            reject(new AppError(502, 'Cloudinary did not return an uploaded image.'))
            return
          }
          resolve({ public_id: result.public_id, secure_url: result.secure_url })
        },
      )
      .end(buffer)
  })

  return {
    imageUrl: cloudinary.url(uploaded.public_id, {
      secure: true,
      transformation: [
        {
          quality: 'auto',
          fetch_format: 'auto',
          width: 1600,
          height: 1600,
          crop: 'limit',
        },
      ],
    }),
    originalImageUrl: uploaded.secure_url,
    publicId: uploaded.public_id,
  }
}

export async function uploadClothingImage(buffer: Buffer): Promise<StoredClothingImage> {
  return uploadImageBuffer(buffer)
}

export async function uploadTransparentClothingImage(
  buffer: Buffer,
): Promise<StoredClothingImage> {
  return uploadImageBuffer(buffer, 'png')
}

export async function deleteClothingImage(publicId: string): Promise<void> {
  if (!cloudinaryConfigured) {
    throw new AppError(503, 'Image storage is unavailable. Configure Cloudinary first.')
  }

  try {
    const result = await cloudinary.uploader.destroy(publicId, {
      invalidate: true,
      resource_type: 'image',
    })
    if (result.result !== 'ok' && result.result !== 'not found') {
      throw new AppError(502, 'The clothing image could not be removed from storage.')
    }
  } catch (error) {
    if (error instanceof AppError) throw error
    throw new AppError(502, 'The clothing image could not be removed from storage.')
  }
}
