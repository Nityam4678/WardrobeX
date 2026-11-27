import type { RequestHandler } from 'express'
import { getCurrentWeather, getWeatherForecast } from '../services/weather.js'
import { sendSuccess } from '../utils/apiResponse.js'
import { validateBody } from '../utils/validateBody.js'
import { weatherLocationQuerySchema } from '../validators/weather.validators.js'

export const getCurrentWeatherController: RequestHandler = async (req, res) => {
  const location = validateBody(weatherLocationQuerySchema, req.query)
  return sendSuccess(res, await getCurrentWeather(location))
}

export const getWeatherForecastController: RequestHandler = async (req, res) => {
  const location = validateBody(weatherLocationQuerySchema, req.query)
  return sendSuccess(res, await getWeatherForecast(location))
}
