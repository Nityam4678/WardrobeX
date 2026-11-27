// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  getCurrentWeather: vi.fn(),
  getWeatherForecast: vi.fn(),
}))

vi.mock('../services/weather.js', () => ({
  getCurrentWeather: mocks.getCurrentWeather,
  getWeatherForecast: mocks.getWeatherForecast,
}))

import { WeatherDashboardCard } from './WeatherDashboardCard.js'

const originalGeolocationDescriptor = Object.getOwnPropertyDescriptor(
  navigator,
  'geolocation',
)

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
      rainProbability: 55,
      condition: 'Rain',
      description: 'light rain',
    },
  ],
}

function renderCard(onApplyWeather = vi.fn()) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  render(
    <QueryClientProvider client={queryClient}>
      <WeatherDashboardCard onApplyWeather={onApplyWeather} />
    </QueryClientProvider>,
  )
  return onApplyWeather
}

describe('weather dashboard card', () => {
  beforeEach(() => {
    mocks.getCurrentWeather.mockReset().mockResolvedValue(currentWeather)
    mocks.getWeatherForecast.mockReset().mockResolvedValue(forecast)
  })

  afterEach(() => {
    cleanup()
    if (originalGeolocationDescriptor) {
      Object.defineProperty(navigator, 'geolocation', originalGeolocationDescriptor)
    } else {
      Reflect.deleteProperty(navigator, 'geolocation')
    }
    vi.restoreAllMocks()
  })

  it('only requests geolocation after the user activates location access', async () => {
    const getCurrentPosition = vi.fn((success: PositionCallback) => {
      success({
        coords: { latitude: 51.5072, longitude: -0.1276 },
      } as GeolocationPosition)
    })
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: { getCurrentPosition },
    })

    const onApplyWeather = renderCard()
    expect(getCurrentPosition).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: /use my location/i }))
    expect(await screen.findByText('broken clouds')).toBeTruthy()
    expect(getCurrentPosition).toHaveBeenCalledTimes(1)
    expect(mocks.getCurrentWeather).toHaveBeenCalledWith({
      lat: 51.5072,
      lon: -0.1276,
    })
    expect(screen.getAllByText('55%')).toHaveLength(2)

    fireEvent.click(screen.getByRole('button', { name: /use current weather/i }))
    expect(onApplyWeather).toHaveBeenCalledWith(
      {
        temperatureC: 19,
        rainProbability: 55,
        humidity: 65,
        condition: 'Clouds',
      },
      'London',
    )
  })

  it('looks up a manually selected city and applies a daily forecast', async () => {
    const onApplyWeather = renderCard()
    fireEvent.change(screen.getByLabelText('Choose a city'), {
      target: { value: 'London' },
    })
    fireEvent.click(screen.getByRole('button', { name: /search/i }))

    expect(await screen.findByText('broken clouds')).toBeTruthy()
    expect(mocks.getWeatherForecast).toHaveBeenCalledWith({ city: 'London' })
    fireEvent.click(screen.getByRole('button', { name: /use forecast for/i }))
    expect(onApplyWeather).toHaveBeenCalledWith(
      {
        temperatureC: 20,
        rainProbability: 55,
        humidity: 68,
        condition: 'Rain',
      },
      expect.stringMatching(/^London · /),
    )
  })

  it('keeps the forecast optional when the weather provider is unavailable', async () => {
    mocks.getCurrentWeather.mockRejectedValue(
      new Error(
        'Live weather is not configured. Enter weather details manually to continue.',
      ),
    )
    mocks.getWeatherForecast.mockRejectedValue(
      new Error(
        'Live weather is not configured. Enter weather details manually to continue.',
      ),
    )
    renderCard()

    fireEvent.change(screen.getByLabelText('Choose a city'), {
      target: { value: 'London' },
    })
    fireEvent.click(screen.getByRole('button', { name: /search/i }))

    expect(await screen.findByText('Live weather is unavailable.')).toBeTruthy()
    expect(
      screen.getByText(/recommendations remain available with manual weather details/i),
    ).toBeTruthy()
    await waitFor(() => expect(mocks.getCurrentWeather).toHaveBeenCalled())
  })
})
