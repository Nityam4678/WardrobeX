import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import type { Server } from 'node:http'
import jwt from 'jsonwebtoken'
import mongoose from 'mongoose'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  searchAmazonProducts: vi.fn(),
}))

vi.mock('../services/amazonCreators.js', () => ({
  searchAmazonProducts: mocks.searchAmazonProducts,
}))
vi.mock('../config/env.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../config/env.js')>()),
  amazonCreatorsConfigured: true,
}))

import { app } from '../app.js'
import { connectDatabase } from '../config/database.js'
import { env } from '../config/env.js'
import { ClothingItem } from '../models/ClothingItem.js'
import { ShoppingRecommendation } from '../models/ShoppingRecommendation.js'
import { User } from '../models/User.js'

interface ApiEnvelope<T> {
  success: boolean
  data: T
  error?: { message: string }
}

const testId = randomUUID()
const ownerEmail = `shopping-owner-${testId}@example.test`
const otherEmail = `shopping-other-${testId}@example.test`
let server: Server
let apiOrigin: string
let ownerToken: string
let otherToken: string
let ownerId: string
let otherId: string
let ownerItemIds: string[]
let foreignItemId: string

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
  category: 'Shirts' | 'Trousers',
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
    style: 'Smart casual',
    suitableOccasions: [],
    description: '',
    tags: [],
  })
}

const product = {
  id: 'B000000001',
  name: 'Live catalog shoes',
  brand: 'Example Brand',
  imageUrl: 'https://m.media-amazon.com/images/item.jpg',
  productUrl: 'https://www.amazon.in/dp/B000000001?tag=wardrobex-21',
  price: { amount: 1499, currency: 'INR', displayAmount: '₹1,499.00' },
  availability: 'IN_STOCK',
}

describe('shopping APIs', () => {
  beforeAll(async () => {
    await connectDatabase(env.MONGODB_URI)
    const [owner, other] = await User.create([
      { name: 'Shopping Owner', email: ownerEmail, passwordHash: 'unused' },
      { name: 'Another Shopping User', email: otherEmail, passwordHash: 'unused' },
    ])
    ownerId = owner.id
    otherId = other.id
    ownerToken = accessToken(ownerId)
    otherToken = accessToken(otherId)
    const [shirt, trousers, foreignItem] = await Promise.all([
      seedItem(ownerId, 'red-shirt', 'Shirts', 'Red'),
      seedItem(ownerId, 'black-trousers', 'Trousers', 'Black'),
      seedItem(otherId, 'foreign-shirt', 'Shirts', 'Blue'),
    ])
    ownerItemIds = [shirt.id, trousers.id]
    foreignItemId = foreignItem.id

    server = app.listen(0)
    await once(server, 'listening')
    const address = server.address()
    if (!address || typeof address === 'string') {
      throw new Error('Test server did not bind to a TCP port.')
    }
    apiOrigin = `http://127.0.0.1:${address.port}/api/shopping`
  })

  beforeEach(() => {
    mocks.searchAmazonProducts.mockReset()
    mocks.searchAmazonProducts.mockResolvedValue({ products: [product] })
  })

  afterAll(async () => {
    await ShoppingRecommendation.deleteMany({ userId: { $in: [ownerId, otherId] } })
    await ClothingItem.deleteMany({ userId: { $in: [ownerId, otherId] } })
    await User.deleteMany({ _id: { $in: [ownerId, otherId] } })
    if (server?.listening) {
      await new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()))
      })
    }
    await mongoose.disconnect()
  })

  it('requires authentication and creates a user-scoped catalog-backed match', async () => {
    const unauthorized = await fetch(`${apiOrigin}/missing-items`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ itemIds: ownerItemIds }),
    })
    expect(unauthorized.status).toBe(401)

    const response = await fetch(`${apiOrigin}/missing-items`, {
      method: 'POST',
      headers: { ...authHeaders(ownerToken), 'content-type': 'application/json' },
      body: JSON.stringify({
        itemIds: ownerItemIds,
        brand: 'Example Brand',
        minPrice: 500,
        maxPrice: 2500,
      }),
    })
    const result = (await response.json()) as ApiEnvelope<{
      id: string
      catalogStatus: string
      suggestions: Array<{ slot: string; status: string; products: (typeof product)[] }>
    }>

    expect(response.status).toBe(201)
    expect(result.data.catalogStatus).toBe('ready')
    expect(result.data.suggestions).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          slot: 'footwear',
          status: 'shopping',
          products: [expect.objectContaining({ id: product.id, price: product.price })],
        }),
      ]),
    )
    expect(mocks.searchAmazonProducts).toHaveBeenCalledWith(
      expect.objectContaining({
        searchIndex: 'Shoes',
        brand: 'Example Brand',
        minPrice: 500,
        maxPrice: 2500,
      }),
    )
  })

  it('keeps recommendation history private and rejects wardrobe items owned by another user', async () => {
    const ownerHistory = await fetch(`${apiOrigin}/recommendations`, {
      headers: authHeaders(ownerToken),
    })
    const ownerResult = (await ownerHistory.json()) as ApiEnvelope<{
      recommendations: Array<{ id: string }>
    }>
    expect(ownerHistory.status).toBe(200)
    expect(ownerResult.data.recommendations.length).toBeGreaterThan(0)

    const otherHistory = await fetch(`${apiOrigin}/recommendations`, {
      headers: authHeaders(otherToken),
    })
    const otherResult = (await otherHistory.json()) as ApiEnvelope<{
      recommendations: unknown[]
    }>
    expect(otherResult.data.recommendations).toHaveLength(0)

    const foreignItemResponse = await fetch(`${apiOrigin}/missing-items`, {
      method: 'POST',
      headers: { ...authHeaders(ownerToken), 'content-type': 'application/json' },
      body: JSON.stringify({ itemIds: [foreignItemId] }),
    })
    expect(foreignItemResponse.status).toBe(422)
  })

  it('rejects duplicate selected pieces and inverted price ranges', async () => {
    const duplicateResponse = await fetch(`${apiOrigin}/missing-items`, {
      method: 'POST',
      headers: { ...authHeaders(ownerToken), 'content-type': 'application/json' },
      body: JSON.stringify({ itemIds: [ownerItemIds[0], ownerItemIds[0]] }),
    })
    expect(duplicateResponse.status).toBe(400)

    const invertedBudgetResponse = await fetch(`${apiOrigin}/missing-items`, {
      method: 'POST',
      headers: { ...authHeaders(ownerToken), 'content-type': 'application/json' },
      body: JSON.stringify({
        itemIds: ownerItemIds,
        minPrice: 2000,
        maxPrice: 1000,
      }),
    })
    expect(invertedBudgetResponse.status).toBe(400)
    expect(mocks.searchAmazonProducts).not.toHaveBeenCalled()
  })
})
