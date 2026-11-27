import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('../config/env.js', () => ({
  env: { OPENWEATHERMAP_API_KEY: 'test-weather-api-key' },
  openWeatherConfigured: true,
}))

import {
  aggregateDailyForecast,
  getCurrentWeather,
  type ForecastPeriod,
} from './weather.js'

function period(
  timestamp: string,
  values: Partial<Omit<ForecastPeriod, 'timestampSeconds'>> = {},
): ForecastPeriod {
  return {
    timestampSeconds: Date.parse(timestamp) / 1000,
    temperatureC: 20,
    minTemperatureC: 18,
    maxTemperatureC: 22,
    humidity: 60,
    rainProbability: 10,
    condition: 'Clouds',
    description: 'scattered clouds',
    ...values,
  }
}

describe('daily weather forecast aggregation', () => {
  it('groups forecast periods by local date and summarizes temperature, rain, and conditions', () => {
    const forecast = aggregateDailyForecast(
      [
        period('2026-07-14T08:00:00Z', {
          temperatureC: 20,
          minTemperatureC: 17,
          maxTemperatureC: 23,
          humidity: 60,
          rainProbability: 40,
          condition: 'Rain',
          description: 'light rain',
        }),
        period('2026-07-14T11:00:00Z', {
          temperatureC: 24,
          minTemperatureC: 20,
          maxTemperatureC: 27,
          humidity: 80,
          rainProbability: 80,
          condition: 'Rain',
          description: 'moderate rain',
        }),
        period('2026-07-14T14:00:00Z', {
          temperatureC: 28,
          minTemperatureC: 24,
          maxTemperatureC: 31,
          humidity: 70,
          rainProbability: 20,
          condition: 'Clouds',
          description: 'few clouds',
        }),
        period('2026-07-14T22:00:00Z', {
          temperatureC: 16,
          condition: 'Clear',
          description: 'clear sky',
        }),
      ],
      2 * 60 * 60,
    )

    expect(forecast).toHaveLength(2)
    expect(forecast[0]).toMatchObject({
      date: '2026-07-14',
      temperatureC: 24,
      minTemperatureC: 17,
      maxTemperatureC: 31,
      humidity: 70,
      rainProbability: 80,
      condition: 'Rain',
      description: 'light rain',
    })
    expect(forecast[1]?.date).toBe('2026-07-15')
  })

  it('returns an empty list when no forecast periods are available', () => {
    expect(aggregateDailyForecast([], 0)).toEqual([])
  })
})

describe('OpenWeatherMap client', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('requests metric weather with the server-side API key and normalizes current conditions', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          name: 'Paris',
          sys: { country: 'FR' },
          main: {
            temp: 22.4,
            feels_like: 22,
            temp_min: 19,
            temp_max: 24,
            humidity: 57,
          },
          weather: [{ main: 'Clouds', description: 'broken clouds' }],
          wind: { speed: 4.1 },
          dt: 1_784_010_000,
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      ),
    )
    vi.stubGlobal('fetch', fetchMock)

    const current = await getCurrentWeather({ city: 'Paris' })
    const url = new URL(fetchMock.mock.calls[0]?.[0] as string)

    expect(url.searchParams.get('q')).toBe('Paris')
    expect(url.searchParams.get('units')).toBe('metric')
    expect(url.searchParams.get('appid')).toBe('test-weather-api-key')
    expect(current).toMatchObject({
      location: { city: 'Paris', country: 'FR' },
      temperatureC: 22.4,
      humidity: 57,
      condition: 'Clouds',
      description: 'broken clouds',
      windSpeedMps: 4.1,
    })
  })
})
