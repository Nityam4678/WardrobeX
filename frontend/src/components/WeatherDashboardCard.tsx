import { useState, type FormEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  CircleAlert,
  Cloud,
  CloudRain,
  CloudSun,
  Droplets,
  LocateFixed,
  MapPin,
  Search,
  Sun,
  Thermometer,
  Wind,
} from 'lucide-react'
import { getApiErrorMessage } from '../utils/apiError'
import {
  getCurrentWeather,
  getWeatherForecast,
  type WeatherForecastDay,
  type WeatherLocationQuery,
} from '../services/weather'
import type { OutfitWeather } from '../services/outfits'
import './WeatherDashboardCard.css'

function dayLabel(date: string): string {
  return new Date(`${date}T12:00:00Z`).toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  })
}

function WeatherIcon({ condition }: { condition: string }) {
  const normalized = condition.toLocaleLowerCase()
  if (/rain|drizzle|thunder|storm|snow/.test(normalized)) {
    return <CloudRain aria-hidden="true" size={20} />
  }
  if (/cloud|mist|fog|haze/.test(normalized)) {
    return <CloudSun aria-hidden="true" size={20} />
  }
  if (/clear|sun/.test(normalized)) return <Sun aria-hidden="true" size={20} />
  return <Cloud aria-hidden="true" size={20} />
}

export function WeatherDashboardCard({
  onApplyWeather,
}: {
  onApplyWeather: (weather: OutfitWeather, location: string) => void
}) {
  const [city, setCity] = useState('')
  const [selectedLocation, setSelectedLocation] = useState<WeatherLocationQuery | null>(
    null,
  )
  const [isLocating, setIsLocating] = useState(false)
  const [locationError, setLocationError] = useState<string | null>(null)

  const currentQuery = useQuery({
    queryKey: ['weather-current', selectedLocation],
    queryFn: () =>
      selectedLocation
        ? getCurrentWeather(selectedLocation)
        : Promise.reject(new Error('Choose a location to get current weather.')),
    enabled: selectedLocation !== null,
    staleTime: 10 * 60 * 1000,
  })
  const forecastQuery = useQuery({
    queryKey: ['weather-forecast', selectedLocation],
    queryFn: () =>
      selectedLocation
        ? getWeatherForecast(selectedLocation)
        : Promise.reject(new Error('Choose a location to get the forecast.')),
    enabled: selectedLocation !== null,
    staleTime: 30 * 60 * 1000,
  })

  const current = currentQuery.data
  const days = forecastQuery.data?.days ?? []
  const today = days[0]
  const weatherError = currentQuery.error ?? forecastQuery.error

  function searchCity(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const trimmedCity = city.trim()
    if (!trimmedCity) return
    setLocationError(null)
    setSelectedLocation({ city: trimmedCity })
  }

  function useBrowserLocation() {
    setLocationError(null)
    if (!navigator.geolocation) {
      setLocationError(
        'Location access is not available in this browser. Search for a city instead.',
      )
      return
    }

    setIsLocating(true)
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setCity('')
        setSelectedLocation({ lat: coords.latitude, lon: coords.longitude })
        setIsLocating(false)
      },
      (error) => {
        setIsLocating(false)
        setLocationError(
          error.code === error.PERMISSION_DENIED
            ? 'Location permission was not granted. You can search for a city instead.'
            : 'We could not determine your location. You can search for a city instead.',
        )
      },
      { enableHighAccuracy: false, maximumAge: 600_000, timeout: 10_000 },
    )
  }

  function applyCurrentWeather() {
    if (!current || !today) return
    onApplyWeather(
      {
        temperatureC: current.temperatureC,
        rainProbability: today.rainProbability,
        humidity: current.humidity,
        condition: current.condition,
      },
      current.location.city,
    )
  }

  function applyForecast(day: WeatherForecastDay) {
    const location = forecastQuery.data?.location.city ?? current?.location.city
    if (!location) return
    onApplyWeather(
      {
        temperatureC: day.temperatureC,
        rainProbability: day.rainProbability,
        humidity: day.humidity,
        condition: day.condition,
      },
      `${location} · ${dayLabel(day.date)}`,
    )
  }

  return (
    <section aria-labelledby="weather-dashboard-title" className="weather-dashboard">
      <div className="weather-dashboard-heading">
        <div>
          <p className="weather-dashboard-eyebrow">
            <Sun aria-hidden="true" size={13} /> WEATHER, YOUR WAY
          </p>
          <h3 id="weather-dashboard-title">Dress for the day.</h3>
          <p>
            Weather is only requested after you choose a city or allow location access.
          </p>
        </div>
        {current && (
          <span className="weather-location-label">
            <MapPin aria-hidden="true" size={12} />
            {current.location.city}
            {current.location.country ? `, ${current.location.country}` : ''}
          </span>
        )}
      </div>

      <div className="weather-location-controls">
        <form className="weather-city-form" onSubmit={searchCity}>
          <label htmlFor="weather-city">Choose a city</label>
          <div>
            <input
              autoComplete="off"
              id="weather-city"
              maxLength={100}
              onChange={(event) => setCity(event.target.value)}
              placeholder="e.g. London"
              value={city}
            />
            <button disabled={!city.trim()} type="submit">
              <Search aria-hidden="true" size={14} /> Search
            </button>
          </div>
        </form>
        <button
          className="weather-location-button"
          disabled={isLocating}
          onClick={useBrowserLocation}
          type="button"
        >
          <LocateFixed aria-hidden="true" size={15} />
          {isLocating ? 'Finding location…' : 'Use my location'}
        </button>
      </div>

      {locationError && (
        <p className="weather-inline-error" role="alert">
          <CircleAlert aria-hidden="true" size={14} /> {locationError}
        </p>
      )}

      {selectedLocation === null ? (
        <div className="weather-dashboard-empty">
          <Cloud aria-hidden="true" size={22} />
          <p>
            Search a city or choose “Use my location” to see current conditions and the
            forecast.
          </p>
        </div>
      ) : currentQuery.isLoading || forecastQuery.isLoading ? (
        <div aria-live="polite" className="weather-dashboard-loading" role="status">
          <span className="weather-loading-mark" /> Checking the forecast…
        </div>
      ) : weatherError && !current ? (
        <div className="weather-dashboard-fallback" role="status">
          <CircleAlert aria-hidden="true" size={17} />
          <div>
            <strong>Live weather is unavailable.</strong>
            <p>
              {getApiErrorMessage(
                weatherError,
                'Try again or enter weather manually below.',
              )}
            </p>
            <small>
              Your outfit recommendations remain available with manual weather details.
            </small>
          </div>
        </div>
      ) : current ? (
        <>
          {weatherError && (
            <p className="weather-inline-error" role="alert">
              Forecast details are unavailable. Current conditions are still shown.
            </p>
          )}
          <div className="weather-current">
            <div className="weather-current-condition">
              <WeatherIcon condition={current.condition} />
              <div>
                <strong>{Math.round(current.temperatureC)}°</strong>
                <span>{current.description}</span>
              </div>
            </div>
            <dl className="weather-current-details">
              <div>
                <dt>
                  <Thermometer aria-hidden="true" size={12} /> Feels like
                </dt>
                <dd>{Math.round(current.feelsLikeC)}°C</dd>
              </div>
              <div>
                <dt>
                  <Droplets aria-hidden="true" size={12} /> Humidity
                </dt>
                <dd>{current.humidity}%</dd>
              </div>
              <div>
                <dt>
                  <CloudRain aria-hidden="true" size={12} /> Today’s rain
                </dt>
                <dd>{today ? `${today.rainProbability}%` : 'Unavailable'}</dd>
              </div>
              <div>
                <dt>
                  <Wind aria-hidden="true" size={12} /> Wind
                </dt>
                <dd>{Math.round(current.windSpeedMps * 3.6)} km/h</dd>
              </div>
            </dl>
            <button
              className="weather-apply-button"
              disabled={!today}
              onClick={applyCurrentWeather}
              type="button"
            >
              Use current weather
            </button>
          </div>

          {days.length > 0 && (
            <div aria-label="Daily forecast" className="weather-forecast">
              <div className="weather-forecast-title">
                <strong>Coming days</strong>
                <span>Choose a day to plan ahead</span>
              </div>
              <div className="weather-forecast-days">
                {days.map((day) => (
                  <button
                    aria-label={`Use forecast for ${dayLabel(day.date)}`}
                    className="weather-forecast-day"
                    key={day.date}
                    onClick={() => applyForecast(day)}
                    type="button"
                  >
                    <span>{dayLabel(day.date)}</span>
                    <WeatherIcon condition={day.condition} />
                    <strong>
                      {day.maxTemperatureC}° <small>{day.minTemperatureC}°</small>
                    </strong>
                    <small className="weather-forecast-rain">
                      <CloudRain aria-hidden="true" size={11} /> {day.rainProbability}%
                    </small>
                    <small>{day.humidity}% humidity</small>
                  </button>
                ))}
              </div>
            </div>
          )}
        </>
      ) : null}
    </section>
  )
}
