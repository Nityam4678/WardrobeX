import { env } from '../config/env.js'
import { AppError } from '../utils/AppError.js'

const REMOVEBG_ENDPOINT = 'https://api.remove.bg/v1.0/removebg'
const MAX_PROCESSED_IMAGE_BYTES = 15 * 1024 * 1024

export async function removeClothingBackground(imageUrl: string): Promise<Buffer> {
  if (!env.REMOVEBG_API_KEY) {
    throw new AppError(503, 'Background removal is not configured.')
  }

  const form = new FormData()
  form.append('image_url', imageUrl)
  form.append('size', 'auto')
  form.append('format', 'png')

  let response: Response
  try {
    response = await fetch(REMOVEBG_ENDPOINT, {
      method: 'POST',
      headers: { 'X-Api-Key': env.REMOVEBG_API_KEY },
      body: form,
      signal: AbortSignal.timeout(45_000),
    })
  } catch {
    throw new AppError(502, 'The background removal service could not be reached.')
  }

  if (!response.ok) {
    if (response.status === 401 || response.status === 403) {
      throw new AppError(503, 'The background removal service credentials are invalid.')
    }
    if (response.status === 429) {
      throw new AppError(
        503,
        'The background removal service is temporarily rate-limited.',
      )
    }
    throw new AppError(
      502,
      'The background removal service could not process this image.',
    )
  }

  const contentType = response.headers.get('content-type')?.split(';', 1)[0]
  if (contentType !== 'image/png') {
    throw new AppError(502, 'The background removal service returned an invalid image.')
  }

  const buffer = Buffer.from(await response.arrayBuffer())
  if (buffer.length === 0 || buffer.length > MAX_PROCESSED_IMAGE_BYTES) {
    throw new AppError(502, 'The processed image has an unsupported size.')
  }
  return buffer
}
