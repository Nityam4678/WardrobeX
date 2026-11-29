import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import type { Server } from 'node:http'
import jwt from 'jsonwebtoken'
import mongoose from 'mongoose'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { app } from '../app.js'
import { connectDatabase } from '../config/database.js'
import { env } from '../config/env.js'
import { ClothingItem } from '../models/ClothingItem.js'
import { CustomOutfit } from '../models/CustomOutfit.js'
import { OutfitRecommendation } from '../models/OutfitRecommendation.js'
import { OutfitWearEvent } from '../models/OutfitWearEvent.js'
import { User } from '../models/User.js'

interface ApiEnvelope<T> {
  success: boolean
  data: T
  error?: { message: string }
}

const testId = randomUUID()
const ownerEmail = `analytics-owner-${testId}@example.test`
const otherEmail = `analytics-other-${testId}@example.test`
let server: Server
let apiOrigin: string
let ownerToken: string
let otherToken: string
let ownerId: string
let otherId: string
let shirtId: string
let shoesId: string
let savedOutfitId: string
let recommendationId: string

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
  category: 'Shirts' | 'Jeans' | 'Shoes',
  color: string,
  secondaryColors: string[] = [],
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
    secondaryColors,
    fabric: '',
    pattern: 'Solid',
    season: 'All season',
    suitableSeasons: [],
    formality: 'Casual',
    formalityScore: 2,
    style: 'Casual',
    suitableOccasions: ['College', 'Office'],
    description: '',
    tags: [],
  })
}

describe('user-specific analytics APIs', () => {
  beforeAll(async () => {
    await connectDatabase(env.MONGODB_URI)
    const [owner, other] = await User.create([
      {
        name: 'Analytics Owner',
        email: ownerEmail,
        passwordHash: 'unused',
      },
      {
        name: 'Analytics Other',
        email: otherEmail,
        passwordHash: 'unused',
      },
    ])
    ownerId = owner.id
    otherId = other.id
    ownerToken = accessToken(ownerId)
    otherToken = accessToken(otherId)

    const [shirt, jeans, shoes] = await Promise.all([
      seedItem(ownerId, 'red-shirt', 'Shirts', 'Red', ['White']),
      seedItem(ownerId, 'blue-jeans', 'Jeans', 'Blue'),
      seedItem(ownerId, 'black-shoes', 'Shoes', 'Black'),
      seedItem(otherId, 'other-shirt', 'Shirts', 'Purple'),
    ])
    shirtId = shirt.id
    shoesId = shoes.id

    const savedOutfit = await CustomOutfit.create({
      userId: ownerId,
      name: 'Office edit',
      slots: {
        top: shirt._id,
        bottom: jeans._id,
        outerwear: null,
        footwear: shoes._id,
        accessories: null,
      },
      score: 88,
      isFavorite: true,
    })
    savedOutfitId = savedOutfit.id

    const recommendation = await OutfitRecommendation.create({
      userId: ownerId,
      occasion: 'Office',
      weather: {
        temperatureC: 20,
        rainProbability: 0,
        humidity: 40,
        condition: 'Clear',
      },
      preferences: { preferredColors: [], favoriteItemIds: [] },
      items: [
        {
          itemId: shirt._id,
          name: shirt.name,
          category: shirt.category,
          imageUrl: shirt.imageUrl,
          primaryColor: shirt.primaryColor,
          style: shirt.style,
          formalityScore: shirt.formalityScore,
        },
        {
          itemId: jeans._id,
          name: jeans.name,
          category: jeans.category,
          imageUrl: jeans.imageUrl,
          primaryColor: jeans.primaryColor,
          style: jeans.style,
          formalityScore: jeans.formalityScore,
        },
      ],
      signature: `${shirt.id}:${jeans.id}`,
      score: 88,
      colorHarmony: { type: 'neutral', explanation: 'A balanced palette.' },
      occasionSuitability: 'Suitable for office.',
      weatherSuitability: 'Suitable for mild weather.',
      stylingTips: ['Keep it simple.'],
      stylingTipsSource: 'rules',
      wornAt: new Date('2026-10-01T10:00:00.000Z'),
      isFavorite: true,
    })
    recommendationId = recommendation.id

    await OutfitWearEvent.create([
      {
        userId: ownerId,
        outfitType: 'custom',
        outfitId: savedOutfit._id,
        outfitName: savedOutfit.name,
        itemIds: [shirt._id, jeans._id, shoes._id],
        occasion: 'Office',
        wornAt: new Date('2026-11-20T10:00:00.000Z'),
      },
      {
        userId: ownerId,
        outfitType: 'custom',
        outfitId: savedOutfit._id,
        outfitName: savedOutfit.name,
        itemIds: [shirt._id, jeans._id, shoes._id],
        occasion: 'College',
        wornAt: new Date('2026-11-25T10:00:00.000Z'),
      },
    ])

    server = app.listen(0)
    await once(server, 'listening')
    const address = server.address()
    if (!address || typeof address === 'string') {
      throw new Error('Test server did not bind to a TCP port.')
    }
    apiOrigin = `http://127.0.0.1:${address.port}/api`
  })

  afterAll(async () => {
    await OutfitWearEvent.deleteMany({ userId: { $in: [ownerId, otherId] } })
    await OutfitRecommendation.deleteMany({ userId: { $in: [ownerId, otherId] } })
    await CustomOutfit.deleteMany({ userId: { $in: [ownerId, otherId] } })
    await ClothingItem.deleteMany({ userId: { $in: [ownerId, otherId] } })
    await User.deleteMany({ _id: { $in: [ownerId, otherId] } })
    if (server?.listening) {
      await new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()))
      })
    }
    await mongoose.disconnect()
  })

  it('requires authentication and reports owner-scoped overview, distributions, and usage', async () => {
    expect((await fetch(`${apiOrigin}/analytics/overview`)).status).toBe(401)

    const overviewResponse = await fetch(`${apiOrigin}/analytics/overview`, {
      headers: authHeaders(ownerToken),
    })
    const overview = (await overviewResponse.json()) as ApiEnvelope<{
      totalWardrobeItems: number
      totalSavedOutfits: number
      totalFavoriteOutfits: number
      totalWearEvents: number
      wardrobeUtilizationPercent: number
    }>
    expect(overviewResponse.status).toBe(200)
    expect(overview.data).toEqual({
      totalWardrobeItems: 3,
      totalSavedOutfits: 1,
      totalFavoriteOutfits: 2,
      totalWearEvents: 3,
      wardrobeUtilizationPercent: 100,
    })

    const wardrobeResponse = await fetch(`${apiOrigin}/analytics/wardrobe`, {
      headers: authHeaders(ownerToken),
    })
    const wardrobe = (await wardrobeResponse.json()) as ApiEnvelope<{
      categoryDistribution: Array<{ category: string; count: number }>
      colorDistribution: Array<{ color: string; count: number }>
    }>
    expect(wardrobeResponse.status).toBe(200)
    expect(wardrobe.data.categoryDistribution).toEqual(
      expect.arrayContaining([
        { category: 'Shirts', count: 1 },
        { category: 'Jeans', count: 1 },
        { category: 'Shoes', count: 1 },
      ]),
    )
    expect(wardrobe.data.colorDistribution).toEqual(
      expect.arrayContaining([
        { color: 'Red', count: 1 },
        { color: 'White', count: 1 },
      ]),
    )

    const usageResponse = await fetch(`${apiOrigin}/analytics/usage`, {
      headers: authHeaders(ownerToken),
    })
    const usage = (await usageResponse.json()) as ApiEnvelope<{
      mostUsedItems: Array<{ id: string; wearCount: number }>
      leastUsedItems: Array<{ id: string; wearCount: number }>
      forgottenItems: Array<{ id: string; wearCount: number }>
      recentHistory: Array<{ occasion: string; itemCount: number }>
    }>
    expect(usageResponse.status).toBe(200)
    expect(usage.data.mostUsedItems).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: shirtId, wearCount: 3 })]),
    )
    expect(usage.data.leastUsedItems).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: shoesId, wearCount: 2 })]),
    )
    expect(usage.data.forgottenItems).toEqual([])
    expect(usage.data.recentHistory[0]).toMatchObject({
      occasion: 'College',
      itemCount: 3,
    })

    const otherOverviewResponse = await fetch(`${apiOrigin}/analytics/overview`, {
      headers: authHeaders(otherToken),
    })
    const otherOverview = (await otherOverviewResponse.json()) as ApiEnvelope<{
      totalWardrobeItems: number
      totalSavedOutfits: number
      totalWearEvents: number
      wardrobeUtilizationPercent: number
    }>
    expect(otherOverview.data).toMatchObject({
      totalWardrobeItems: 1,
      totalSavedOutfits: 0,
      totalWearEvents: 0,
      wardrobeUtilizationPercent: 0,
    })
  })

  it('records repeat wears with user-selected date and occasion and toggles outfit favorites', async () => {
    const wornAt = '2026-11-28T15:00:00.000Z'
    const wearResponse = await fetch(`${apiOrigin}/outfits/${savedOutfitId}/worn`, {
      method: 'POST',
      headers: { ...authHeaders(ownerToken), 'content-type': 'application/json' },
      body: JSON.stringify({ wornAt, occasion: 'Party' }),
    })
    const wear = (await wearResponse.json()) as ApiEnvelope<{
      wornAt: string
      occasion: string
    }>
    expect(wearResponse.status).toBe(201)
    expect(wear.data).toMatchObject({ wornAt, occasion: 'Party' })

    const recommendationWearResponse = await fetch(
      `${apiOrigin}/outfits/recommendations/${recommendationId}/worn`,
      {
        method: 'POST',
        headers: { ...authHeaders(ownerToken), 'content-type': 'application/json' },
        body: JSON.stringify({
          wornAt: '2026-11-27T15:00:00.000Z',
          occasion: 'Date',
        }),
      },
    )
    expect(recommendationWearResponse.status).toBe(200)

    const favoriteResponse = await fetch(
      `${apiOrigin}/outfits/recommendations/${recommendationId}/favorite`,
      {
        method: 'PATCH',
        headers: { ...authHeaders(ownerToken), 'content-type': 'application/json' },
        body: JSON.stringify({ favorite: false }),
      },
    )
    const favorite = (await favoriteResponse.json()) as ApiEnvelope<{
      isFavorite: boolean
    }>
    expect(favoriteResponse.status).toBe(200)
    expect(favorite.data.isFavorite).toBe(false)

    const customFavoriteResponse = await fetch(
      `${apiOrigin}/outfits/${savedOutfitId}/favorite`,
      {
        method: 'PATCH',
        headers: { ...authHeaders(ownerToken), 'content-type': 'application/json' },
        body: JSON.stringify({ favorite: false }),
      },
    )
    const customFavorite = (await customFavoriteResponse.json()) as ApiEnvelope<{
      isFavorite: boolean
    }>
    expect(customFavoriteResponse.status).toBe(200)
    expect(customFavorite.data.isFavorite).toBe(false)

    const forbiddenFavorite = await fetch(
      `${apiOrigin}/outfits/${savedOutfitId}/favorite`,
      {
        method: 'PATCH',
        headers: { ...authHeaders(otherToken), 'content-type': 'application/json' },
        body: JSON.stringify({ favorite: false }),
      },
    )
    expect(forbiddenFavorite.status).toBe(404)
  })

  it('rejects future wear dates and invalid favorite input', async () => {
    const futureDate = new Date(Date.now() + 60_000).toISOString()
    const invalidWear = await fetch(`${apiOrigin}/outfits/${savedOutfitId}/worn`, {
      method: 'POST',
      headers: { ...authHeaders(ownerToken), 'content-type': 'application/json' },
      body: JSON.stringify({ wornAt: futureDate, occasion: 'Office' }),
    })
    expect(invalidWear.status).toBe(400)

    const invalidFavorite = await fetch(
      `${apiOrigin}/outfits/${savedOutfitId}/favorite`,
      {
        method: 'PATCH',
        headers: { ...authHeaders(ownerToken), 'content-type': 'application/json' },
        body: JSON.stringify({ favorite: 'yes' }),
      },
    )
    expect(invalidFavorite.status).toBe(400)
  })
})
