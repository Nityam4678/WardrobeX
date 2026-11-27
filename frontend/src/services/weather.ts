import { api, type ApiResponse } from './api'

export interface WeatherLocationQuery {
  city?: string
  lat?: number
  lon?: number
}

export interface WeatherLocation {
  city: string
  country: string
}

export interface CurrentWeather {
  location: WeatherLocation
  temperatureC: number
  feelsLikeC: number
  minTemperatureC: number
  maxTemperatureC: number
  humidity: number
  condition: string
  description: string
  windSpeedMps: number
  observedAt: string
}

export interface WeatherForecastDay {
  date: string
  temperatureC: number
  minTemperatureC: number
  maxTemperatureC: number
  humidity: number
  rainProbability: number
  condition: string
  description: string
}

export interface WeatherForecast {
  location: WeatherLocation
  days: WeatherForecastDay[]
}

export async function getCurrentWeather(
  location: WeatherLocationQuery,
): Promise<CurrentWeather> {
  const { data } = await api.get<ApiResponse<CurrentWeather>>('/weather/current', {
    params: location,
  })
  return data.data
}

export async function getWeatherForecast(
  location: WeatherLocationQuery,
): Promise<WeatherForecast> {
  const { data } = await api.get<ApiResponse<WeatherForecast>>('/weather/forecast', {
    params: location,
  })
  return data.data
}
