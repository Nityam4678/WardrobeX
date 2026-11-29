// Runtime validation coverage for: account sessions and protected profile routes
import { once } from 'node:events'
import type { Server } from 'node:http'
import { randomUUID } from 'node:crypto'
import bcrypt from 'bcryptjs'
import mongoose from 'mongoose'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { app } from '../app.js'
import { connectDatabase } from '../config/database.js'
import { env, smtpConfigured } from '../config/env.js'
import { User } from '../models/User.js'

interface ResponseEnvelope<T> {
  success: boolean
  data: T
  error?: { message: string; details?: Array<{ path: string; message: string }> }
}

interface SessionPayload {
  accessToken: string
  user: { id: string; name: string; email: string; createdAt: string }
}

let server: Server
let apiOrigin: string
const testEmail = `wardrobex-${randomUUID()}@example.test`
const testPassword = 'wardrobe-test-passphrase'

function getCookie(response: Response): string {
  const setCookie = response.headers.get('set-cookie')
  if (!setCookie) throw new Error('Authentication response did not set a refresh cookie.')
  return setCookie.split(';', 1)[0]
}

async function postJson(path: string, body: unknown): Promise<Response> {
  return fetch(`${apiOrigin}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
}

describe('authentication API', () => {
  beforeAll(async () => {
    await connectDatabase(env.MONGODB_URI)
    server = app.listen(0)
    await once(server, 'listening')
    const address = server.address()
    if (!address || typeof address === 'string') {
      throw new Error('Test server did not bind to a TCP port.')
    }
    apiOrigin = `http://127.0.0.1:${address.port}/api`
  })

  afterAll(async () => {
    await User.deleteOne({ email: testEmail })
    if (server?.listening) {
      await new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()))
      })
    }
    await mongoose.disconnect()
  })

  it('validates registration input before creating an account', async () => {
    const response = await postJson('/auth/register', {
      name: '',
      email: 'not-an-email',
      password: 'short',
    })
    const body = (await response.json()) as ResponseEnvelope<never>

    expect(response.status).toBe(400)
    expect(body.success).toBe(false)
    expect(body.error?.details?.length).toBeGreaterThan(0)
  })

  it('registers, logs in, rotates and revokes refresh tokens, and protects profiles', async () => {
    expect((await fetch(`${apiOrigin}/auth/refresh`, { method: 'POST' })).status).toBe(
      204,
    )

    const unauthorizedProfile = await fetch(`${apiOrigin}/users/profile`)
    expect(unauthorizedProfile.status).toBe(401)

    const registration = await postJson(
      '/auth/register',
      {
        name: 'Wardrobe Tester',
        email: testEmail,
        password: testPassword,
      },
      20_000,
    )
    const registeredBody = (await registration.json()) as ResponseEnvelope<SessionPayload>
    const fullSetCookieHeader = registration.headers.get('set-cookie')

    expect(registration.status).toBe(201)
    expect(fullSetCookieHeader).toContain('HttpOnly')
    expect(fullSetCookieHeader).toContain('SameSite=Strict')
    expect(registeredBody.data.user.email).toBe(testEmail)
    expect(registeredBody.data.user).not.toHaveProperty('passwordHash')
    const savedUser = await User.findOne({ email: testEmail }).select('+passwordHash')
    expect(savedUser?.passwordHash).not.toBe(testPassword)
    expect(await bcrypt.compare(testPassword, savedUser?.passwordHash ?? '')).toBe(true)

    const loginResponse = await postJson('/auth/login', {
      email: testEmail,
      password: testPassword,
    })
    const loginBody = (await loginResponse.json()) as ResponseEnvelope<SessionPayload>
    const loginCookie = getCookie(loginResponse)

    expect(loginResponse.status).toBe(200)
    expect(loginBody.data.accessToken).toBeTruthy()
    const wrongPassword = await postJson('/auth/login', {
      email: testEmail,
      password: 'incorrect-password',
    })
    const unknownEmail = await postJson('/auth/login', {
      email: `missing-${randomUUID()}@example.test`,
      password: 'incorrect-password',
    })
    expect(wrongPassword.status).toBe(401)
    expect(unknownEmail.status).toBe(401)
    expect(await wrongPassword.json()).toEqual(await unknownEmail.json())

    const meResponse = await fetch(`${apiOrigin}/auth/me`, {
      headers: { authorization: `Bearer ${loginBody.data.accessToken}` },
    })
    expect(meResponse.status).toBe(200)

    const profileUpdate = await fetch(`${apiOrigin}/users/profile`, {
      method: 'PUT',
      headers: {
        authorization: `Bearer ${loginBody.data.accessToken}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ name: 'Updated Wardrobe Tester' }),
    })
    const profileBody = (await profileUpdate.json()) as ResponseEnvelope<
      SessionPayload['user']
    >
    expect(profileUpdate.status).toBe(200)
    expect(profileBody.data.name).toBe('Updated Wardrobe Tester')

    const refreshResponse = await fetch(`${apiOrigin}/auth/refresh`, {
      method: 'POST',
      headers: { cookie: loginCookie },
    })
    const refreshBody = (await refreshResponse.json()) as ResponseEnvelope<SessionPayload>
    const rotatedCookie = getCookie(refreshResponse)

    expect(refreshResponse.status).toBe(200)
    expect(refreshBody.data.accessToken).not.toBe(loginBody.data.accessToken)
    expect(
      (
        await fetch(`${apiOrigin}/auth/refresh`, {
          method: 'POST',
          headers: { cookie: loginCookie },
        })
      ).status,
    ).toBe(401)

    const logoutResponse = await fetch(`${apiOrigin}/auth/logout`, {
      method: 'POST',
      headers: { cookie: rotatedCookie },
    })
    expect(logoutResponse.status).toBe(204)
    expect(
      (
        await fetch(`${apiOrigin}/auth/me`, {
          headers: { authorization: `Bearer ${refreshBody.data.accessToken}` },
        })
      ).status,
    ).toBe(401)

    const revokedRefresh = await fetch(`${apiOrigin}/auth/refresh`, {
      method: 'POST',
      headers: { cookie: rotatedCookie },
    })
    expect(revokedRefresh.status).toBe(401)

    const loginAgain = await postJson('/auth/login', {
      email: testEmail,
      password: testPassword,
    })
    expect(loginAgain.status).toBe(200)
    const profile = await fetch(`${apiOrigin}/users/profile`, {
      headers: {
        authorization: `Bearer ${
          ((await loginAgain.json()) as ResponseEnvelope<SessionPayload>).data.accessToken
        }`,
      },
    })
    const savedProfile = (await profile.json()) as ResponseEnvelope<
      SessionPayload['user']
    >
    expect(profile.status).toBe(200)
    expect(savedProfile.data.name).toBe('Updated Wardrobe Tester')
  })

  it('reports unconfigured password-reset delivery explicitly', async () => {
    if (smtpConfigured) return

    const response = await postJson('/auth/forgot-password', { email: testEmail })
    const body = (await response.json()) as ResponseEnvelope<never>

    expect(response.status).toBe(503)
    expect(body.error?.message).toContain('not configured')
  })
})
