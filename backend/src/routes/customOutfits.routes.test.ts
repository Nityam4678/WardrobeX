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
import { User } from '../models/User.js'

interface ApiEnvelope<T> {
  success: boolean
  data: T
  error?: { message: string }
}

interface PublicCustomOutfit {
  id: string
  name: string
  score: number
  slots: Record<string, { id: string; category: string } | null>
}

const testId = randomUUID()
let server: Server
let apiOrigin: string
let ownerToken: string
let otherToken: string
let ownerId: string
let otherId: string
let topId: string
let bottomId: string
let footwearId: string
let outerwearId: string
let otherItemId: string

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
  label: string,
  category: 'Shirts' | 'Jeans' | 'Sneakers' | 'Jackets',
  color: string,
) {
  return ClothingItem.create({
    userId,
    name: label,
    category,
    subCategory: '',
    imageUrl: `https://images.example.test/${testId}/${label}.webp`,
    originalImageUrl: `https://images.example.test/${testId}/${label}-original.png`,
    imagePublicId: `wardrobex/test/${testId}/${label}`,
    primaryColor: color,
    secondaryColors: [],
    fabric: '',
    pattern: 'Solid',
    season: 'All season',
    suitableSeasons: [],
    formality: 'Casual',
    formalityScore: 2,
    style: 'Casual',
    suitableOccasions: [],
    description: '',
    tags: [],
  })
}

describe('custom outfit APIs', () => {
  beforeAll(async () => {
    await connectDatabase(env.MONGODB_URI)
    const [owner, other] = await User.create([
      {
        name: 'Custom Outfit Owner',
        email: `custom-outfit-owner-${testId}@example.test`,
        passwordHash: 'unused',
      },
      {
        name: 'Custom Outfit Other',
        email: `custom-outfit-other-${testId}@example.test`,
        passwordHash: 'unused',
      },
    ])
    ownerId = owner.id
    otherId = other.id
    ownerToken = accessToken(ownerId)
    otherToken = accessToken(otherId)

    const [top, bottom, footwear, outerwear, otherItem] = await Promise.all([
      seedItem(ownerId, 'builder-top', 'Shirts', 'Blue'),
      seedItem(ownerId, 'builder-bottom', 'Jeans', 'Black'),
      seedItem(ownerId, 'builder-footwear', 'Sneakers', 'White'),
      seedItem(ownerId, 'builder-outerwear', 'Jackets', 'Navy'),
      seedItem(otherId, 'foreign-builder-top', 'Shirts', 'Red'),
    ])
    topId = top.id
    bottomId = bottom.id
    footwearId = footwear.id
    outerwearId = outerwear.id
    otherItemId = otherItem.id

    server = app.listen(0)
    await once(server, 'listening')
    const address = server.address()
    if (!address || typeof address === 'string') {
      throw new Error('Test server did not bind to a TCP port.')
    }
    apiOrigin = `http://127.0.0.1:${address.port}/api`
  })

  afterAll(async () => {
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

  it('creates, lists, reads, updates, and deletes an owned custom outfit', async () => {
    const slots = {
      top: topId,
      bottom: bottomId,
      outerwear: null,
      footwear: footwearId,
      accessories: null,
    }
    const unauthenticated = await fetch(`${apiOrigin}/outfits`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'Everyday edit', slots }),
    })
    expect(unauthenticated.status).toBe(401)

    const createResponse = await fetch(`${apiOrigin}/outfits`, {
      method: 'POST',
      headers: { ...authHeaders(ownerToken), 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'Everyday edit', slots }),
    })
    const created = (await createResponse.json()) as ApiEnvelope<PublicCustomOutfit>
    expect(createResponse.status).toBe(201)
    expect(created.data.name).toBe('Everyday edit')
    expect(created.data.score).toBeGreaterThan(0)
    expect(created.data.slots.top?.id).toBe(topId)

    const listResponse = await fetch(`${apiOrigin}/outfits`, {
      headers: authHeaders(ownerToken),
    })
    const list = (await listResponse.json()) as ApiEnvelope<{
      outfits: PublicCustomOutfit[]
    }>
    expect(listResponse.status).toBe(200)
    expect(list.data.outfits).toHaveLength(1)
    expect(list.data.outfits[0]?.id).toBe(created.data.id)

    const detailResponse = await fetch(`${apiOrigin}/outfits/${created.data.id}`, {
      headers: authHeaders(ownerToken),
    })
    const detail = (await detailResponse.json()) as ApiEnvelope<PublicCustomOutfit>
    expect(detail.data.slots.footwear?.id).toBe(footwearId)

    const updateResponse = await fetch(`${apiOrigin}/outfits/${created.data.id}`, {
      method: 'PUT',
      headers: { ...authHeaders(ownerToken), 'content-type': 'application/json' },
      body: JSON.stringify({
        name: 'Updated edit',
        slots: { ...slots, top: null, outerwear: topId },
      }),
    })
    expect(updateResponse.status).toBe(422)

    const validUpdate = await fetch(`${apiOrigin}/outfits/${created.data.id}`, {
      method: 'PUT',
      headers: { ...authHeaders(ownerToken), 'content-type': 'application/json' },
      body: JSON.stringify({
        name: 'Updated edit',
        slots: { ...slots, outerwear: outerwearId },
      }),
    })
    const updated = (await validUpdate.json()) as ApiEnvelope<PublicCustomOutfit>
    expect(validUpdate.status).toBe(200)
    expect(updated.data.name).toBe('Updated edit')
    expect(updated.data.slots.outerwear?.id).toBe(outerwearId)

    const forbiddenDetail = await fetch(`${apiOrigin}/outfits/${created.data.id}`, {
      headers: authHeaders(otherToken),
    })
    expect(forbiddenDetail.status).toBe(404)

    const deleteResponse = await fetch(`${apiOrigin}/outfits/${created.data.id}`, {
      method: 'DELETE',
      headers: authHeaders(ownerToken),
    })
    expect(deleteResponse.status).toBe(204)
    const missingDetail = await fetch(`${apiOrigin}/outfits/${created.data.id}`, {
      headers: authHeaders(ownerToken),
    })
    expect(missingDetail.status).toBe(404)
  })

  it('rejects repeated or foreign wardrobe items in saved slots', async () => {
    const repeatedItem = await fetch(`${apiOrigin}/outfits`, {
      method: 'POST',
      headers: { ...authHeaders(ownerToken), 'content-type': 'application/json' },
      body: JSON.stringify({
        name: 'Repeated item',
        slots: {
          top: topId,
          bottom: topId,
          outerwear: null,
          footwear: footwearId,
          accessories: null,
        },
      }),
    })
    expect(repeatedItem.status).toBe(400)

    const foreignItem = await fetch(`${apiOrigin}/outfits`, {
      method: 'POST',
      headers: { ...authHeaders(ownerToken), 'content-type': 'application/json' },
      body: JSON.stringify({
        name: 'Foreign piece',
        slots: {
          top: otherItemId,
          bottom: bottomId,
          outerwear: null,
          footwear: footwearId,
          accessories: null,
        },
      }),
    })
    expect(foreignItem.status).toBe(422)
  })
})
