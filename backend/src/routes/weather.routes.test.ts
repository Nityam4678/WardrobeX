import { once } from 'node:events'
import type { Server } from 'node:http'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  getCurrentWeather: vi.fn(),
  getWeatherForecast: vi.fn(),
}))

vi.mock('../middleware/authenticate.js', () => ({
  authenticate: (_request: unknown, _response: unknown, next: () => void) => next(),
}))
vi.mock('../services/weather.js', () => ({
  getCurrentWeather: mocks.getCurrentWeather,
  getWeatherForecast: mocks.getWeatherForecast,
}))

import { app } from '../app.js'

const currentWeather = {
  location: { city: 'London', country: 'GB' },
  temperatureC: 19,
  feelsLikeC: 18,
  minTemperatureC: 16,
  maxTemperatureC: 21,
  humidity: 65,
  condition: 'Clouds',
  description: 'broken clouds',
  windSpeedMps: 3.2,
  observedAt: '2026-07-14T09:00:00.000Z',
}

const forecast = {
  location: { city: 'London', country: 'GB' },
  days: [
    {
      date: '2026-07-14',
      temperatureC: 20,
      minTemperatureC: 16,
      maxTemperatureC: 23,
      humidity: 68,
      rainProbability: 20,
      condition: 'Clouds',
      description: 'scattered clouds',
    },
  ],
}

describe('weather APIs', () => {
  let server: Server
  let apiOrigin: string

  beforeAll(async () => {
    server = app.listen(0)
    await once(server, 'listening')
    const address = server.address()
    if (!address || typeof address === 'string') {
      throw new Error('Test server did not bind to a TCP port.')
    }
    apiOrigin = `http://127.0.0.1:${address.port}/api/weather`
  })

  beforeEach(() => {
    mocks.getCurrentWeather.mockReset()
    mocks.getWeatherForecast.mockReset()
    mocks.getCurrentWeather.mockResolvedValue(currentWeather)
    mocks.getWeatherForecast.mockResolvedValue(forecast)
  })

  afterAll(async () => {
    if (server?.listening) {
      await new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()))
      })
    }
  })

  it('returns current and daily weather for a manually selected city', async () => {
    const currentResponse = await fetch(`${apiOrigin}/current?city=London`)
    const currentResult = await currentResponse.json()
    expect(currentResponse.status).toBe(200)
    expect(currentResult.data).toEqual(currentWeather)
    expect(mocks.getCurrentWeather).toHaveBeenCalledWith({ city: 'London' })

    const forecastResponse = await fetch(`${apiOrigin}/forecast?city=London`)
    const forecastResult = await forecastResponse.json()
    expect(forecastResponse.status).toBe(200)
    expect(forecastResult.data.days).toHaveLength(1)
    expect(mocks.getWeatherForecast).toHaveBeenCalledWith({ city: 'London' })
  })

  it('supports permission-approved coordinates and rejects incomplete locations', async () => {
    const coordinatesResponse = await fetch(
      `${apiOrigin}/current?lat=51.5072&lon=-0.1276`,
    )
    expect(coordinatesResponse.status).toBe(200)
    expect(mocks.getCurrentWeather).toHaveBeenCalledWith({
      lat: 51.5072,
      lon: -0.1276,
    })

    const invalidResponse = await fetch(`${apiOrigin}/forecast?lat=51.5072`)
    expect(invalidResponse.status).toBe(400)
    expect(mocks.getWeatherForecast).not.toHaveBeenCalled()
  })
})
