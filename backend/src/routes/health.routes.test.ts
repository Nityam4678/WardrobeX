// Runtime validation coverage for: API health endpoint
import { once } from 'node:events'
import type { Server } from 'node:http'
import mongoose from 'mongoose'
import { afterEach, expect, it } from 'vitest'
import { app } from '../app.js'

let server: Server | undefined

afterEach(async () => {
  if (server?.listening) {
    await new Promise<void>((resolve, reject) => {
      server?.close((error) => (error ? reject(error) : resolve()))
    })
  }
  server = undefined
})

it('returns API status and MongoDB connection state', async () => {
  server = app.listen(0)
  await once(server, 'listening')
  const address = server.address()

  if (!address || typeof address === 'string') {
    throw new Error('Test server did not bind to a TCP port.')
  }

  const response = await fetch(`http://127.0.0.1:${address.port}/api/health`)
  const body: {
    success: boolean
    data: { status: string; service: string; database: string }
    error?: { message: string }
  } = await response.json()

  const databaseConnected = mongoose.connection.readyState === 1
  const expectedStatus = databaseConnected ? 200 : 503
  expect(response.status).toBe(expectedStatus)
  if (databaseConnected) {
    expect(body).toEqual({
      success: true,
      data: { status: 'ok', service: 'wardrobex-api', database: 'connected' },
    })
  } else {
    expect(body).toMatchObject({
      success: false,
      error: { message: 'Database is unavailable.' },
    })
  }
})
