// Runtime validation coverage for: private wardrobe item management
import { once } from 'node:events'
import type { Server } from 'node:http'
import { randomUUID } from 'node:crypto'
import jwt from 'jsonwebtoken'
import mongoose from 'mongoose'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

const cloudinaryMocks = vi.hoisted(() => ({
  uploadClothingImage: vi.fn(),
  deleteClothingImage: vi.fn(),
}))

vi.mock('../services/cloudinary.js', () => cloudinaryMocks)

import { app } from '../app.js'
import { connectDatabase } from '../config/database.js'
import { env } from '../config/env.js'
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

function accessToken(userId: string): string {
  return jwt.sign({ tokenUse: 'access', sessionVersion: 0 }, env.JWT_ACCESS_SECRET, {
    subject: userId,
    expiresIn: 600,
  })
}

function authHeaders(token: string): HeadersInit {
  return { authorization: `Bearer ${token}` }
}

function clothingForm(name: string, category = 'Shirts'): FormData {
  const formData = new FormData()
  formData.append(
    'data',
    JSON.stringify({
      name,
      category,
      primaryColor: 'Cream',
      secondaryColors: ['Olive'],
      suitableOccasions: ['Everyday'],
      tags: ['favourite'],
    }),
  )
  formData.append('image', new Blob(['image data'], { type: 'image/png' }), 'item.png')
  return formData
}

describe('wardrobe API', () => {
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
    cloudinaryMocks.uploadClothingImage.mockImplementation(async () => ({
      imageUrl: 'https://images.example.test/wardrobe-item.webp',
      originalImageUrl: 'https://images.example.test/wardrobe-item-original.png',
      publicId: `wardrobex/closet/${randomUUID()}`,
    }))
    cloudinaryMocks.deleteClothingImage.mockResolvedValue(undefined)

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
    await User.deleteMany({ _id: { $in: [ownerId, otherId] } })
    if (server?.listening) {
      await new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()))
      })
    }
    await mongoose.disconnect()
  })

  it('requires an authenticated owner and an image on creation', async () => {
    const unauthorized = await fetch(`${apiOrigin}/wardrobe`, {
      method: 'POST',
      body: clothingForm('Not allowed'),
    })
    expect(unauthorized.status).toBe(401)

    const missingImage = new FormData()
    missingImage.append(
      'data',
      JSON.stringify({ name: 'No photo', category: 'Shirts', primaryColor: 'Blue' }),
    )
    const response = await fetch(`${apiOrigin}/wardrobe`, {
      method: 'POST',
      headers: authHeaders(ownerToken),
      body: missingImage,
    })
    const payload = (await response.json()) as ResponseEnvelope<never>
    expect(response.status).toBe(400)
    expect(payload.error?.message).toContain('Choose an image')
  })

  it('creates, filters, paginates, updates, and isolates user wardrobe items', async () => {
    const firstResponse = await fetch(`${apiOrigin}/wardrobe`, {
      method: 'POST',
      headers: authHeaders(ownerToken),
      body: clothingForm('Linen favourite'),
    })
    const firstBody = (await firstResponse.json()) as ResponseEnvelope<PublicClothingItem>
    expect(firstResponse.status).toBe(201)
    expect(firstBody.data.name).toBe('Linen favourite')
    expect(firstBody.data).not.toHaveProperty('userId')
    expect(cloudinaryMocks.uploadClothingImage).toHaveBeenCalled()
    const firstItemId = firstBody.data.id

    const secondResponse = await fetch(`${apiOrigin}/wardrobe`, {
      method: 'POST',
      headers: authHeaders(ownerToken),
      body: clothingForm('Everyday denim', 'Jeans'),
    })
    expect(secondResponse.status).toBe(201)

    const otherCreate = await fetch(`${apiOrigin}/wardrobe`, {
      method: 'POST',
      headers: authHeaders(otherToken),
      body: clothingForm('Private jacket', 'Jackets'),
    })
    expect(otherCreate.status).toBe(201)

    const filtered = await fetch(
      `${apiOrigin}/wardrobe?category=Shirts&color=cream&occasion=everyday&limit=1`,
      { headers: authHeaders(ownerToken) },
    )
    const filteredBody = (await filtered.json()) as ResponseEnvelope<{
      items: PublicClothingItem[]
      pagination: { total: number; pages: number }
      stats: { total: number }
    }>
    expect(filtered.status).toBe(200)
    expect(filteredBody.data.items).toHaveLength(1)
    expect(filteredBody.data.items[0]?.name).toBe('Linen favourite')
    expect(filteredBody.data.pagination.total).toBe(1)
    expect(filteredBody.data.stats.total).toBe(2)

    const firstPage = await fetch(`${apiOrigin}/wardrobe?limit=1`, {
      headers: authHeaders(ownerToken),
    })
    const firstPageBody = (await firstPage.json()) as ResponseEnvelope<{
      items: PublicClothingItem[]
      pagination: { total: number; pages: number; page: number }
    }>
    expect(firstPageBody.data.items).toHaveLength(1)
    expect(firstPageBody.data.pagination).toMatchObject({
      total: 2,
      pages: 2,
      page: 1,
    })

    const otherList = await fetch(`${apiOrigin}/wardrobe`, {
      headers: authHeaders(otherToken),
    })
    const otherBody = (await otherList.json()) as ResponseEnvelope<{
      items: PublicClothingItem[]
      stats: { total: number }
    }>
    expect(otherBody.data.stats.total).toBe(1)
    expect(otherBody.data.items[0]?.name).toBe('Private jacket')

    const ownerDetail = await fetch(`${apiOrigin}/wardrobe/${firstItemId}`, {
      headers: authHeaders(ownerToken),
    })
    expect(ownerDetail.status).toBe(200)

    const forbiddenDetail = await fetch(`${apiOrigin}/wardrobe/${firstItemId}`, {
      headers: authHeaders(otherToken),
    })
    expect(forbiddenDetail.status).toBe(404)

    const updateResponse = await fetch(`${apiOrigin}/wardrobe/${firstItemId}`, {
      method: 'PUT',
      headers: {
        ...authHeaders(ownerToken),
        'content-type': 'application/json',
      },
      body: JSON.stringify({ name: 'My linen favourite' }),
    })
    const updateBody =
      (await updateResponse.json()) as ResponseEnvelope<PublicClothingItem>
    expect(updateResponse.status).toBe(200)
    expect(updateBody.data.name).toBe('My linen favourite')

    const forbiddenDelete = await fetch(`${apiOrigin}/wardrobe/${firstItemId}`, {
      method: 'DELETE',
      headers: authHeaders(otherToken),
    })
    expect(forbiddenDelete.status).toBe(404)

    const deleteResponse = await fetch(`${apiOrigin}/wardrobe/${firstItemId}`, {
      method: 'DELETE',
      headers: authHeaders(ownerToken),
    })
    expect(deleteResponse.status).toBe(204)
    expect(cloudinaryMocks.deleteClothingImage).toHaveBeenCalledOnce()
    expect(await ClothingItem.exists({ _id: firstItemId })).toBeNull()
  })
})
