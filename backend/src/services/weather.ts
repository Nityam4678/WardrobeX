import { z } from 'zod'
import { env, openWeatherConfigured } from '../config/env.js'
import { AppError } from '../utils/AppError.js'

const API_BASE_URL = 'https://api.openweathermap.org/data/2.5'
const REQUEST_TIMEOUT_MS = 8_000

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

export interface ForecastPeriod {
  timestampSeconds: number
  temperatureC: number
  minTemperatureC: number
  maxTemperatureC: number
  humidity: number
  rainProbability: number
  condition: string
  description: string
}

const weatherConditionSchema = z
  .object({
    main: z.string().min(1),
    description: z.string().min(1),
  })
  .passthrough()

const currentResponseSchema = z
  .object({
    name: z.string().min(1),
    sys: z.object({ country: z.string().optional() }).passthrough(),
    main: z
      .object({
        temp: z.number(),
        feels_like: z.number(),
        temp_min: z.number(),
        temp_max: z.number(),
        humidity: z.number().int().min(0).max(100),
      })
      .passthrough(),
    weather: z.array(weatherConditionSchema).min(1),
    wind: z.object({ speed: z.number().nonnegative() }).passthrough().optional(),
    dt: z.number().int(),
  })
  .passthrough()

const forecastResponseSchema = z
  .object({
    list: z
      .array(
        z
          .object({
            dt: z.number().int(),
            main: z
              .object({
                temp: z.number(),
                temp_min: z.number(),
                temp_max: z.number(),
                humidity: z.number().int().min(0).max(100),
              })
              .passthrough(),
            weather: z.array(weatherConditionSchema).min(1),
            pop: z.number().min(0).max(1),
            dt_txt: z.string(),
          })
          .passthrough(),
      )
      .min(1),
    city: z
      .object({
        name: z.string().min(1),
        country: z.string().optional(),
        timezone: z.number().int(),
      })
      .passthrough(),
  })
  .passthrough()

function createRequestUrl(
  endpoint: 'weather' | 'forecast',
  location: WeatherLocationQuery,
  apiKey: string,
): URL {
  const url = new URL(`${API_BASE_URL}/${endpoint}`)
  url.searchParams.set('appid', apiKey)
  url.searchParams.set('units', 'metric')
  if (location.city) {
    url.searchParams.set('q', location.city)
  } else {
    url.searchParams.set('lat', String(location.lat))
    url.searchParams.set('lon', String(location.lon))
  }
  return url
}

async function requestWeatherData(
  endpoint: 'weather' | 'forecast',
  location: WeatherLocationQuery,
): Promise<unknown> {
  if (!openWeatherConfigured || !env.OPENWEATHERMAP_API_KEY) {
    throw new AppError(
      503,
      'Live weather is not configured. Enter weather details manually to continue.',
    )
  }

  let response: Response
  try {
    response = await fetch(
      createRequestUrl(endpoint, location, env.OPENWEATHERMAP_API_KEY),
      { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) },
    )
  } catch (error) {
    if (
      error instanceof Error &&
      (error.name === 'TimeoutError' || error.name === 'AbortError')
    ) {
      throw new AppError(504, 'The weather service took too long to respond.')
    }
    if (error instanceof TypeError) {
      throw new AppError(502, 'The weather service could not be reached.')
    }
    throw error
  }

  if (response.status === 404) {
    throw new AppError(404, 'We could not find weather for that city or location.')
  }
  if (response.status === 401) {
    throw new AppError(503, 'The weather service key is invalid or inactive.')
  }
  if (response.status === 429) {
    throw new AppError(503, 'The weather service is temporarily rate-limited.')
  }
  if (!response.ok) {
    throw new AppError(502, 'The weather service is temporarily unavailable.')
  }

  try {
    return await response.json()
  } catch (error) {
    if (error instanceof SyntaxError) {
      throw new AppError(502, 'The weather service returned an invalid response.')
    }
    throw error
  }
}

function parseUpstreamResponse<Schema extends z.ZodType>(
  schema: Schema,
  value: unknown,
): z.infer<Schema> {
  const result = schema.safeParse(value)
  if (!result.success) {
    throw new AppError(502, 'The weather service returned an unexpected response.')
  }
  return result.data
}

export function aggregateDailyForecast(
  periods: ForecastPeriod[],
  timezoneOffsetSeconds: number,
): WeatherForecastDay[] {
  const periodsByDate = new Map<string, ForecastPeriod[]>()

  for (const period of periods) {
    const date = new Date((period.timestampSeconds + timezoneOffsetSeconds) * 1000)
      .toISOString()
      .slice(0, 10)
    const dailyPeriods = periodsByDate.get(date) ?? []
    dailyPeriods.push(period)
    periodsByDate.set(date, dailyPeriods)
  }

  return [...periodsByDate].map(([date, dailyPeriods]) => {
    const conditionCounts = new Map<string, number>()
    for (const period of dailyPeriods) {
      conditionCounts.set(
        period.condition,
        (conditionCounts.get(period.condition) ?? 0) + 1,
      )
    }
    const condition = [...conditionCounts].reduce(
      (mostCommon, candidate) => (candidate[1] > mostCommon[1] ? candidate : mostCommon),
      ['', 0],
    )[0]
    const representative = dailyPeriods.find((period) => period.condition === condition)

    return {
      date,
      temperatureC: Math.round(
        dailyPeriods.reduce((total, period) => total + period.temperatureC, 0) /
          dailyPeriods.length,
      ),
      minTemperatureC: Math.round(
        Math.min(...dailyPeriods.map((period) => period.minTemperatureC)),
      ),
      maxTemperatureC: Math.round(
        Math.max(...dailyPeriods.map((period) => period.maxTemperatureC)),
      ),
      humidity: Math.round(
        dailyPeriods.reduce((total, period) => total + period.humidity, 0) /
          dailyPeriods.length,
      ),
      rainProbability: Math.round(
        Math.max(...dailyPeriods.map((period) => period.rainProbability)),
      ),
      condition,
      description: representative?.description ?? condition,
    }
  })
}

export async function getCurrentWeather(
  location: WeatherLocationQuery,
): Promise<CurrentWeather> {
  const data = parseUpstreamResponse(
    currentResponseSchema,
    await requestWeatherData('weather', location),
  )
  const condition = data.weather[0]
  if (!condition) {
    throw new AppError(502, 'The weather service omitted current conditions.')
  }
  return {
    location: { city: data.name, country: data.sys.country ?? '' },
    temperatureC: data.main.temp,
    feelsLikeC: data.main.feels_like,
    minTemperatureC: data.main.temp_min,
    maxTemperatureC: data.main.temp_max,
    humidity: data.main.humidity,
    condition: condition.main,
    description: condition.description,
    windSpeedMps: data.wind?.speed ?? 0,
    observedAt: new Date(data.dt * 1000).toISOString(),
  }
}

export async function getWeatherForecast(
  location: WeatherLocationQuery,
): Promise<WeatherForecast> {
  const data = parseUpstreamResponse(
    forecastResponseSchema,
    await requestWeatherData('forecast', location),
  )
  const periods: ForecastPeriod[] = data.list.map((period) => {
    const condition = period.weather[0]
    if (!condition) {
      throw new AppError(502, 'The weather service omitted a forecast condition.')
    }
    return {
      timestampSeconds: period.dt,
      temperatureC: period.main.temp,
      minTemperatureC: period.main.temp_min,
      maxTemperatureC: period.main.temp_max,
      humidity: period.main.humidity,
      rainProbability: period.pop * 100,
      condition: condition.main,
      description: condition.description,
    }
  })
  return {
    location: { city: data.city.name, country: data.city.country ?? '' },
    days: aggregateDailyForecast(periods, data.city.timezone),
  }
}
