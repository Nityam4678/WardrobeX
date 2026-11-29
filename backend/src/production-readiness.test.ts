import { createHash, randomUUID } from 'node:crypto'
import mongoose from 'mongoose'
import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  analyzeClothingImage: vi.fn(),
  generateOutfitStyling: vi.fn(),
  searchAmazonProducts: vi.fn(),
}))

vi.mock('./services/clothingRecognition.js', () => ({
  analyzeClothingImage: mocks.analyzeClothingImage,
}))
vi.mock('./services/outfitStyling.js', () => ({
  generateOutfitStyling: mocks.generateOutfitStyling,
}))
vi.mock('./services/amazonCreators.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./services/amazonCreators.js')>()),
  searchAmazonProducts: mocks.searchAmazonProducts,
}))
vi.mock('./config/env.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./config/env.js')>()),
  amazonCreatorsConfigured: true,
}))

import { app } from './app.js'
import { connectDatabase } from './config/database.js'
import { env } from './config/env.js'
import { ClothingAnalysis } from './models/ClothingAnalysis.js'
import { ClothingItem } from './models/ClothingItem.js'
import { CustomOutfit } from './models/CustomOutfit.js'
import { OutfitRecommendation } from './models/OutfitRecommendation.js'
import { OutfitWearEvent } from './models/OutfitWearEvent.js'
import { ShoppingRecommendation } from './models/ShoppingRecommendation.js'
import { User } from './models/User.js'

const email = `production-journey-${randomUUID()}@example.test`
const product = {
  id: 'B000000001',
  name: 'Verified catalog item',
  brand: 'Example Brand',
  imageUrl: 'https://m.media-amazon.com/images/item.jpg',
  productUrl: 'https://www.amazon.in/dp/B000000001?tag=wardrobex-21',
  price: { amount: 1499, currency: 'INR', displayAmount: '₹1,499.00' },
  availability: 'IN_STOCK',
}
const attributes = {
  category: 'Shirts',
  subCategory: 'Casual shirt',
  primaryColor: 'Blue',
  secondaryColors: [],
  fabric: null,
  fabricConfidence: 'low',
  pattern: 'Solid',
  style: 'Casual',
  formalityScore: 2,
  seasons: ['Summer'],
  occasions: ['College'],
  description: 'Blue casual shirt',
  confidence: 0.8,
  uncertainFields: ['fabric'],
}

let userId: string

describe('production API journey with external services mocked', () => {
  beforeAll(async () => {
    await connectDatabase(env.MONGODB_URI)
    mocks.analyzeClothingImage.mockImplementation(
      async (ownerId: string, file: { buffer: Buffer }) => {
        const analysis = await ClothingAnalysis.create({
          userId: ownerId,
          imageHash: createHash('sha256').update(file.buffer).digest('hex'),
          originalImageUrl: 'https://images.example.test/original.png',
          originalImagePublicId: `journey/original/${randomUUID()}`,
          processedImageUrl: 'https://images.example.test/transparent.webp',
          processedImagePublicId: `journey/transparent/${randomUUID()}`,
          attributes,
          expiresAt: new Date(Date.now() + 60 * 60 * 1000),
          savedItemId: null,
        })
        return analysis
      },
    )
    mocks.generateOutfitStyling.mockImplementation(
      async (outfits: Array<{ signature: string; stylingTips: string[] }>) => ({
        source: 'rules',
        tipsBySignature: new Map(
          outfits.map((outfit) => [outfit.signature, outfit.stylingTips]),
        ),
      }),
    )
    mocks.searchAmazonProducts.mockResolvedValue({ products: [product] })
  })

  afterAll(async () => {
    if (userId) {
      await Promise.all([
        ClothingAnalysis.deleteMany({ userId }),
        ClothingItem.deleteMany({ userId }),
        CustomOutfit.deleteMany({ userId }),
        OutfitRecommendation.deleteMany({ userId }),
        OutfitWearEvent.deleteMany({ userId }),
        ShoppingRecommendation.deleteMany({ userId }),
        User.deleteOne({ _id: userId }),
      ])
    }
    await mongoose.disconnect()
  })

  it('completes account, digitization, outfit, wear, and shopping APIs', async () => {
    const registration = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Journey Tester',
        email,
        password: 'a-secure-test-passphrase',
      })
      .expect(201)
    userId = registration.body.data.user.id as string
    const registeredCookie = (registration.headers['set-cookie'] as string[])[0]
    expect(registeredCookie).toContain('HttpOnly')

    await request(app)
      .post('/api/auth/logout')
      .set('Cookie', registeredCookie)
      .expect(204)

    const login = await request(app)
      .post('/api/auth/login')
      .send({ email, password: 'a-secure-test-passphrase' })
      .expect(200)
    const token = login.body.data.accessToken as string
    const cookie = (login.headers['set-cookie'] as string[])[0]
    const auth = { Authorization: `Bearer ${token}` }
    const itemIds: string[] = []
    const items = [
      { name: 'Blue shirt', category: 'Shirts' as const, color: 'Blue' },
      { name: 'Black jeans', category: 'Jeans' as const, color: 'Black' },
      { name: 'White sneakers', category: 'Sneakers' as const, color: 'White' },
    ]

    for (const [index, item] of items.entries()) {
      const analysis = await request(app)
        .post('/api/ai/analyze-clothing')
        .set(auth)
        .attach('image', Buffer.from(`image-payload-${index}`), {
          filename: `${index}.png`,
          contentType: 'image/png',
        })
        .expect(200)

      expect(analysis.body.data.processedImageUrl).toContain('transparent.webp')
      const save = await request(app)
        .post('/api/wardrobe/upload')
        .set(auth)
        .send({
          analysisId: analysis.body.data.analysisId,
          data: {
            name: item.name,
            category: item.category,
            primaryColor: item.color,
            suitableOccasions: ['College'],
            formality: 'Casual',
            formalityScore: 2,
            style: 'Casual',
          },
        })
        .expect(201)
      itemIds.push(save.body.data.id as string)
    }

    const wardrobe = await request(app)
      .get('/api/wardrobe?limit=2&page=1')
      .set(auth)
      .expect(200)
    expect(wardrobe.body.data.items).toHaveLength(2)
    expect(wardrobe.body.data.pagination).toMatchObject({ page: 1, limit: 2, total: 3 })

    const generated = await request(app)
      .post('/api/outfits/generate')
      .set(auth)
      .send({
        occasion: 'College',
        weather: {
          temperatureC: 21,
          rainProbability: 10,
          humidity: 45,
          condition: 'Clear',
        },
        preferences: { preferredColors: [], favoriteItemIds: [] },
      })
      .expect(201)
    expect(generated.body.data.recommendations.length).toBeGreaterThan(0)
    const recommendationId = generated.body.data.recommendations[0].id as string

    const savedOutfit = await request(app)
      .post('/api/outfits')
      .set(auth)
      .send({
        name: 'Saved college look',
        slots: {
          top: itemIds[0],
          bottom: itemIds[1],
          outerwear: null,
          footwear: itemIds[2],
          accessories: null,
        },
      })
      .expect(201)
    await request(app)
      .patch(`/api/outfits/${savedOutfit.body.data.id}/favorite`)
      .set(auth)
      .send({ favorite: true })
      .expect(200)

    const wornAt = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()
    await request(app)
      .post(`/api/outfits/recommendations/${recommendationId}/worn`)
      .set(auth)
      .send({ wornAt, occasion: 'College' })
      .expect(200)
    await request(app)
      .post(`/api/outfits/${savedOutfit.body.data.id}/worn`)
      .set(auth)
      .send({ wornAt, occasion: 'College' })
      .expect(201)

    const analytics = await request(app)
      .get('/api/analytics/overview')
      .set(auth)
      .expect(200)
    expect(analytics.body.data).toMatchObject({
      totalWardrobeItems: 3,
      totalSavedOutfits: 1,
      totalWearEvents: 2,
      wardrobeUtilizationPercent: 100,
    })

    const shopping = await request(app)
      .post('/api/shopping/missing-items')
      .set(auth)
      .send({ itemIds })
      .expect(201)
    expect(shopping.body.data.suggestions).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          status: 'shopping',
          products: [expect.objectContaining({ id: product.id })],
        }),
      ]),
    )

    await request(app).post('/api/auth/logout').set('Cookie', cookie).expect(204)
  })
})

describe('API production safety defaults', () => {
  it('returns security headers, private cache policy, and a request correlation ID', async () => {
    const response = await request(app).get('/api/health')
    expect(response.headers['x-content-type-options']).toBe('nosniff')
    expect(response.headers['cache-control']).toBe('private, no-store')
    expect(response.headers['x-request-id']).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
    )
  })

  it('rejects cross-origin refresh and logout attempts', async () => {
    await request(app)
      .post('/api/auth/refresh')
      .set('Origin', 'https://attacker.example')
      .expect(403)
    await request(app)
      .post('/api/auth/logout')
      .set('Origin', 'https://attacker.example')
      .expect(403)
  })

  it('returns client errors for malformed and oversized JSON requests', async () => {
    const malformed = await request(app)
      .post('/api/auth/login')
      .set('Content-Type', 'application/json')
      .send('{')
      .expect(400)
    expect(malformed.body.error.message).toBe('Request JSON is invalid.')

    const oversized = await request(app)
      .post('/api/auth/login')
      .set('Content-Type', 'application/json')
      .send(JSON.stringify({ value: 'x'.repeat(1_100_000) }))
      .expect(413)
    expect(oversized.body.error.message).toBe('JSON requests must be 1 MB or smaller.')
  })
})
