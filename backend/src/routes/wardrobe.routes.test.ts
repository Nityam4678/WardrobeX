// Runtime validation coverage for: private analyzed wardrobe item management
import { createHash, randomUUID } from 'node:crypto'
import { once } from 'node:events'
import type { Server } from 'node:http'
import jwt from 'jsonwebtoken'
import mongoose from 'mongoose'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  analyzeClothingImage: vi.fn(),
  deleteClothingImage: vi.fn(),
}))

vi.mock('../services/clothingRecognition.js', () => ({
  analyzeClothingImage: mocks.analyzeClothingImage,
}))
vi.mock('../services/cloudinary.js', () => ({
  deleteClothingImage: mocks.deleteClothingImage,
}))

import { app } from '../app.js'
import { connectDatabase } from '../config/database.js'
import { env } from '../config/env.js'
import { ClothingAnalysis } from '../models/ClothingAnalysis.js'
import { ClothingItem } from '../models/ClothingItem.js'
import { User } from '../models/User.js'

interface ResponseEnvelope<T> {
  success: boolean
  data: T
  error?: { message: string }
}

interface PublicClothingItem {
  id: string
  name: string
  category: string
  imageUrl: string
  fabric: string
}

interface PublicAnalysis {
  analysisId: string
  processedImageUrl: string
  attributes: { fabric: string | null; fabricConfidence: string }
}

const testId = randomUUID()
const firstEmail = `wardrobe-owner-${testId}@example.test`
const secondEmail = `wardrobe-other-${testId}@example.test`
let server: Server
let apiOrigin: string
let ownerToken: string
let otherToken: string
let ownerId: string
let otherId: string

const recognizedAttributes = {
  category: 'Shirts',
  subCategory: 'Casual Shirt',
  primaryColor: 'Light Blue',
  secondaryColors: ['White'],
  fabric: null,
  fabricConfidence: 'low',
  pattern: 'Solid',
  style: 'Casual',
  formalityScore: 2,
  seasons: ['Summer', 'Spring'],
  occasions: ['College', 'Casual Outing'],
  description: 'Light blue casual shirt',
  confidence: 0.81,
  uncertainFields: ['fabric'],
}

function accessToken(userId: string): string {
  return jwt.sign({ tokenUse: 'access', sessionVersion: 0 }, env.JWT_ACCESS_SECRET, {
    subject: userId,
    expiresIn: 600,
  })
}

function authHeaders(token: string): HeadersInit {
  return { authorization: `Bearer ${token}` }
}

function imageForm(content = 'same sample clothing pixels'): FormData {
  const formData = new FormData()
  formData.append('image', new Blob([content], { type: 'image/png' }), 'shirt.png')
  return formData
}

function saveBody(analysisId: string, name: string, itemId?: string) {
  return {
    analysisId,
    ...(itemId ? { itemId } : {}),
    data: {
      name,
      category: 'Shirts',
      subCategory: 'Casual Shirt',
      primaryColor: 'Light Blue',
      secondaryColors: ['White'],
      fabric: 'Cotton',
      pattern: 'Solid',
      season: 'Summer',
      suitableSeasons: ['Summer', 'Spring'],
      formality: 'Casual',
      formalityScore: 2,
      style: 'Casual',
      suitableOccasions: ['College', 'Casual Outing'],
      description: 'Light blue casual shirt',
      tags: [],
    },
  }
}

async function analyzeImage(token: string): Promise<PublicAnalysis> {
  const response = await fetch(`${apiOrigin}/ai/analyze-clothing`, {
    method: 'POST',
    headers: authHeaders(token),
    body: imageForm(),
  })
  const payload = (await response.json()) as ResponseEnvelope<PublicAnalysis>
  if (!response.ok) throw new Error(payload.error?.message ?? 'Image analysis failed.')
  return payload.data
}

describe('wardrobe and clothing recognition APIs', () => {
  beforeAll(async () => {
    await connectDatabase(env.MONGODB_URI)
    const [owner, other] = await User.create([
      { name: 'Wardrobe Owner', email: firstEmail, passwordHash: 'unused' },
      { name: 'Another User', email: secondEmail, passwordHash: 'unused' },
    ])
    ownerId = owner.id
    otherId = other.id
    ownerToken = accessToken(ownerId)
    otherToken = accessToken(otherId)

    mocks.analyzeClothingImage.mockImplementation(
      async (userId: string, file: { buffer: Buffer }) => {
        const imageHash = createHash('sha256').update(file.buffer).digest('hex')
        return ClothingAnalysis.create({
          userId,
          imageHash,
          originalImageUrl: 'https://images.example.test/original.png',
          originalImagePublicId: `wardrobex/original/${randomUUID()}`,
          processedImageUrl: 'https://images.example.test/transparent.webp',
          processedImagePublicId: `wardrobex/processed/${randomUUID()}`,
          attributes: recognizedAttributes,
          expiresAt: new Date(Date.now() + 60 * 60 * 1000),
          savedItemId: null,
        })
      },
    )
    mocks.deleteClothingImage.mockResolvedValue(undefined)

    server = app.listen(0)
    await once(server, 'listening')
    const address = server.address()
    if (!address || typeof address === 'string') {
      throw new Error('Test server did not bind to a TCP port.')
    }
    apiOrigin = `http://127.0.0.1:${address.port}/api`
  })

  afterAll(async () => {
    await ClothingItem.deleteMany({ userId: { $in: [ownerId, otherId] } })
    await ClothingAnalysis.deleteMany({ userId: { $in: [ownerId, otherId] } })
    await User.deleteMany({ _id: { $in: [ownerId, otherId] } })
    if (server?.listening) {
      await new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()))
      })
    }
    await mongoose.disconnect()
  })

  it('requires authentication and an image for analysis', async () => {
    const unauthorized = await fetch(`${apiOrigin}/ai/analyze-clothing`, {
      method: 'POST',
      body: imageForm(),
    })
    expect(unauthorized.status).toBe(401)

    const missingImage = await fetch(`${apiOrigin}/ai/analyze-clothing`, {
      method: 'POST',
      headers: authHeaders(ownerToken),
      body: new FormData(),
    })
    expect(missingImage.status).toBe(400)
  })

  it('returns validated suggestions and saves user-corrected attributes only to the owner', async () => {
    const analysis = await analyzeImage(ownerToken)
    expect(analysis.analysisId).toBeTruthy()
    expect(analysis.processedImageUrl).toContain('transparent.webp')
    expect(analysis.attributes.fabric).toBeNull()
    expect(analysis.attributes.fabricConfidence).toBe('low')

    const crossAccountSave = await fetch(`${apiOrigin}/wardrobe/upload`, {
      method: 'POST',
      headers: { ...authHeaders(otherToken), 'content-type': 'application/json' },
      body: JSON.stringify(saveBody(analysis.analysisId, 'Private copy')),
    })
    expect(crossAccountSave.status).toBe(404)

    const saveResponse = await fetch(`${apiOrigin}/wardrobe/upload`, {
      method: 'POST',
      headers: { ...authHeaders(ownerToken), 'content-type': 'application/json' },
      body: JSON.stringify(saveBody(analysis.analysisId, 'My light blue shirt')),
    })
    const saved = (await saveResponse.json()) as ResponseEnvelope<PublicClothingItem>
    expect(saveResponse.status).toBe(201)
    expect(saved.data.name).toBe('My light blue shirt')
    expect(saved.data.fabric).toBe('Cotton')
    expect(saved.data.imageUrl).toContain('transparent.webp')
    expect(saved.data).not.toHaveProperty('userId')

    const duplicateSave = await fetch(`${apiOrigin}/wardrobe/upload`, {
      method: 'POST',
      headers: { ...authHeaders(ownerToken), 'content-type': 'application/json' },
      body: JSON.stringify(saveBody(analysis.analysisId, 'A duplicate')),
    })
    const duplicate = (await duplicateSave.json()) as ResponseEnvelope<PublicClothingItem>
    expect(duplicateSave.status).toBe(200)
    expect(duplicate.data.id).toBe(saved.data.id)

    const correctedSave = await fetch(`${apiOrigin}/wardrobe/upload`, {
      method: 'POST',
      headers: { ...authHeaders(ownerToken), 'content-type': 'application/json' },
      body: JSON.stringify(
        saveBody(analysis.analysisId, 'Updated light blue shirt', saved.data.id),
      ),
    })
    const corrected = (await correctedSave.json()) as ResponseEnvelope<PublicClothingItem>
    expect(correctedSave.status).toBe(200)
    expect(corrected.data.id).toBe(saved.data.id)
    expect(corrected.data.name).toBe('Updated light blue shirt')

    const listResponse = await fetch(`${apiOrigin}/wardrobe`, {
      headers: authHeaders(ownerToken),
    })
    const list = (await listResponse.json()) as ResponseEnvelope<{
      items: PublicClothingItem[]
      stats: { total: number }
    }>
    expect(list.data.stats.total).toBe(1)
    expect(list.data.items[0]?.id).toBe(saved.data.id)
    expect(list.data.items[0]?.name).toBe('Updated light blue shirt')
  })

  it('keeps analyses and wardrobe items isolated between accounts and deletes both image assets', async () => {
    const otherAnalysis = await analyzeImage(otherToken)
    const otherSave = await fetch(`${apiOrigin}/wardrobe/upload`, {
      method: 'POST',
      headers: { ...authHeaders(otherToken), 'content-type': 'application/json' },
      body: JSON.stringify(saveBody(otherAnalysis.analysisId, 'Private jacket')),
    })
    expect(otherSave.status).toBe(201)

    const ownerList = await fetch(`${apiOrigin}/wardrobe`, {
      headers: authHeaders(ownerToken),
    })
    const ownerBody = (await ownerList.json()) as ResponseEnvelope<{
      items: PublicClothingItem[]
      stats: { total: number }
    }>
    expect(ownerBody.data.stats.total).toBe(1)
    expect(ownerBody.data.items[0]?.name).toBe('Updated light blue shirt')

    const ownerItemId = ownerBody.data.items[0]?.id
    if (!ownerItemId) throw new Error('Saved clothing item was not returned.')
    const forbiddenDelete = await fetch(`${apiOrigin}/wardrobe/${ownerItemId}`, {
      method: 'DELETE',
      headers: authHeaders(otherToken),
    })
    expect(forbiddenDelete.status).toBe(404)

    const deleteResponse = await fetch(`${apiOrigin}/wardrobe/${ownerItemId}`, {
      method: 'DELETE',
      headers: authHeaders(ownerToken),
    })
    expect(deleteResponse.status).toBe(204)
    expect(mocks.deleteClothingImage).toHaveBeenCalledTimes(2)
    expect(await ClothingItem.exists({ _id: ownerItemId })).toBeNull()
  })
})
