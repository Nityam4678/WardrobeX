import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import type { Server } from 'node:http'
import jwt from 'jsonwebtoken'
import mongoose from 'mongoose'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  generateOutfitStyling: vi.fn(),
}))

vi.mock('../services/outfitStyling.js', () => ({
  generateOutfitStyling: mocks.generateOutfitStyling,
}))

import { app } from '../app.js'
import { connectDatabase } from '../config/database.js'
import { env } from '../config/env.js'
import { ClothingItem } from '../models/ClothingItem.js'
import { OutfitRecommendation } from '../models/OutfitRecommendation.js'
import { User } from '../models/User.js'

interface ApiEnvelope<T> {
  success: boolean
  data: T
  error?: { message: string }
}

interface PublicRecommendation {
  id: string
  score: number
  signature?: string
  items: Array<{ id: string; category: string; imageUrl: string }>
  colorHarmony: { type: string; explanation: string }
  occasionSuitability: string
  weatherSuitability: string
  stylingTips: string[]
  stylingTipsSource: 'ai' | 'rules'
  wornAt: string | null
}

const testId = randomUUID()
const ownerEmail = `outfit-owner-${testId}@example.test`
const otherEmail = `outfit-other-${testId}@example.test`
let server: Server
let apiOrigin: string
let ownerToken: string
let otherToken: string
let ownerId: string
let otherId: string
let otherClothingItemId: string

function accessToken(userId: string): string {
  return jwt.sign({ tokenUse: 'access', sessionVersion: 0 }, env.JWT_ACCESS_SECRET, {
    subject: userId,
    expiresIn: 600,
  })
}

function authHeaders(token: string): HeadersInit {
  return { authorization: `Bearer ${token}` }
}

async function seedItem(
  userId: string,
  name: string,
  category: 'Shirts' | 'T-shirts' | 'Trousers' | 'Jeans' | 'Shoes' | 'Sneakers',
  color: string,
) {
  return ClothingItem.create({
    userId,
    name,
    category,
    subCategory: '',
    imageUrl: `https://images.example.test/${testId}/${name}.webp`,
    originalImageUrl: `https://images.example.test/${testId}/${name}-original.png`,
    imagePublicId: `wardrobex/test/${testId}/${name}`,
    primaryColor: color,
    secondaryColors: [],
    fabric: '',
    pattern: 'Solid',
    season: 'All season',
    suitableSeasons: [],
    formality: 'Casual',
    formalityScore: 2,
    style: 'Casual',
    suitableOccasions: ['College', 'Casual outing'],
    description: '',
    tags: [],
  })
}

const generationRequest = {
  occasion: 'College',
  weather: {
    temperatureC: 21,
    rainProbability: 15,
    humidity: 45,
    condition: 'Clear',
  },
  preferences: {
    preferredColors: ['Blue'],
    preferredStyle: 'Casual',
    formality: 2,
    favoriteItemIds: [],
  },
}

describe('outfit recommendation APIs', () => {
  beforeAll(async () => {
    await connectDatabase(env.MONGODB_URI)
    const [owner, other] = await User.create([
      { name: 'Outfit Owner', email: ownerEmail, passwordHash: 'unused' },
      { name: 'Another Outfit User', email: otherEmail, passwordHash: 'unused' },
    ])
    ownerId = owner.id
    otherId = other.id
    ownerToken = accessToken(ownerId)
    otherToken = accessToken(otherId)

    await Promise.all([
      seedItem(ownerId, 'college-top-blue', 'T-shirts', 'Blue'),
      seedItem(ownerId, 'college-top-red', 'Shirts', 'Red'),
      seedItem(ownerId, 'college-top-green', 'T-shirts', 'Green'),
      seedItem(ownerId, 'college-bottom-black', 'Jeans', 'Black'),
      seedItem(ownerId, 'college-bottom-beige', 'Trousers', 'Beige'),
      seedItem(ownerId, 'college-bottom-blue', 'Jeans', 'Blue'),
      seedItem(ownerId, 'college-shoe-white', 'Sneakers', 'White'),
      seedItem(ownerId, 'college-shoe-brown', 'Shoes', 'Brown'),
      seedItem(ownerId, 'college-shoe-gray', 'Sneakers', 'Gray'),
    ])
    otherClothingItemId = (await seedItem(otherId, 'other-user-shirt', 'Shirts', 'Black'))
      .id

    mocks.generateOutfitStyling.mockImplementation(
      async (candidates: Array<{ signature: string; stylingTips: string[] }>) => ({
        source: 'rules',
        tipsBySignature: new Map(
          candidates.map((candidate) => [candidate.signature, candidate.stylingTips]),
        ),
      }),
    )

    server = app.listen(0)
    await once(server, 'listening')
    const address = server.address()
    if (!address || typeof address === 'string') {
      throw new Error('Test server did not bind to a TCP port.')
    }
    apiOrigin = `http://127.0.0.1:${address.port}/api`
  })

  afterAll(async () => {
    await OutfitRecommendation.deleteMany({ userId: { $in: [ownerId, otherId] } })
    await ClothingItem.deleteMany({ userId: { $in: [ownerId, otherId] } })
    await User.deleteMany({ _id: { $in: [ownerId, otherId] } })
    if (server?.listening) {
      await new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()))
      })
    }
    await mongoose.disconnect()
  })

  it('requires authentication and produces at least three valid recommendations', async () => {
    const unauthorized = await fetch(`${apiOrigin}/outfits/generate`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(generationRequest),
    })
    expect(unauthorized.status).toBe(401)

    const response = await fetch(`${apiOrigin}/outfits/generate`, {
      method: 'POST',
      headers: { ...authHeaders(ownerToken), 'content-type': 'application/json' },
      body: JSON.stringify(generationRequest),
    })
    const result = (await response.json()) as ApiEnvelope<{
      recommendations: PublicRecommendation[]
    }>
    expect(response.status).toBe(201)
    expect(result.data.recommendations.length).toBeGreaterThanOrEqual(3)
    for (const recommendation of result.data.recommendations) {
      expect(recommendation.score).toBeGreaterThanOrEqual(0)
      expect(recommendation.score).toBeLessThanOrEqual(100)
      expect(
        recommendation.items.some((item) =>
          ['Shoes', 'Sneakers'].includes(item.category),
        ),
      ).toBe(true)
      expect(recommendation.colorHarmony.explanation).not.toBe('')
      expect(recommendation.stylingTips.length).toBeGreaterThan(0)
      expect(recommendation.stylingTipsSource).toBe('rules')
    }
  })

  it('persists user-specific history, wear tracking, and repeat avoidance', async () => {
    const firstResponse = await fetch(`${apiOrigin}/outfits/generate`, {
      method: 'POST',
      headers: { ...authHeaders(ownerToken), 'content-type': 'application/json' },
      body: JSON.stringify(generationRequest),
    })
    const first = (await firstResponse.json()) as ApiEnvelope<{
      recommendations: PublicRecommendation[]
    }>
    const firstRecommendation = first.data.recommendations[0]
    if (!firstRecommendation) throw new Error('No outfit recommendation was returned.')

    const markWorn = async (token: string) =>
      fetch(`${apiOrigin}/outfits/recommendations/${firstRecommendation.id}/worn`, {
        method: 'POST',
        headers: authHeaders(token),
      })
    expect((await markWorn(otherToken)).status).toBe(404)
    expect((await markWorn(ownerToken)).status).toBe(200)
    expect((await markWorn(ownerToken)).status).toBe(200)

    const historyResponse = await fetch(`${apiOrigin}/outfits/recommendations?limit=30`, {
      headers: authHeaders(ownerToken),
    })
    const history = (await historyResponse.json()) as ApiEnvelope<{
      recommendations: PublicRecommendation[]
    }>
    expect(historyResponse.status).toBe(200)
    expect(
      history.data.recommendations.find(
        (recommendation) => recommendation.id === firstRecommendation.id,
      )?.wornAt,
    ).not.toBeNull()

    const otherHistory = await fetch(`${apiOrigin}/outfits/recommendations`, {
      headers: authHeaders(otherToken),
    })
    const otherResult = (await otherHistory.json()) as ApiEnvelope<{
      recommendations: PublicRecommendation[]
    }>
    expect(otherResult.data.recommendations).toHaveLength(0)

    const secondResponse = await fetch(`${apiOrigin}/outfits/generate`, {
      method: 'POST',
      headers: { ...authHeaders(ownerToken), 'content-type': 'application/json' },
      body: JSON.stringify(generationRequest),
    })
    const second = (await secondResponse.json()) as ApiEnvelope<{
      recommendations: PublicRecommendation[]
    }>
    const priorSignatures = new Set(
      first.data.recommendations.map((recommendation) =>
        recommendation.items
          .map((item) => item.id)
          .sort()
          .join(':'),
      ),
    )
    expect(
      second.data.recommendations.some(
        (recommendation) =>
          !priorSignatures.has(
            recommendation.items
              .map((item) => item.id)
              .sort()
              .join(':'),
          ),
      ),
    ).toBe(true)
  })

  it('rejects foreign favorite items and reports when no suitable outfit exists', async () => {
    const foreignFavorite = await fetch(`${apiOrigin}/outfits/generate`, {
      method: 'POST',
      headers: { ...authHeaders(ownerToken), 'content-type': 'application/json' },
      body: JSON.stringify({
        ...generationRequest,
        preferences: { favoriteItemIds: [otherClothingItemId] },
      }),
    })
    expect(foreignFavorite.status).toBe(422)

    const unsuitableOccasion = await fetch(`${apiOrigin}/outfits/generate`, {
      method: 'POST',
      headers: { ...authHeaders(ownerToken), 'content-type': 'application/json' },
      body: JSON.stringify({ ...generationRequest, occasion: 'Wedding' }),
    })
    expect(unsuitableOccasion.status).toBe(422)
  })
})
