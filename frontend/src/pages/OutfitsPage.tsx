import { useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ArrowRight,
  Check,
  CloudRain,
  Heart,
  Shirt,
  Sparkles,
  Sun,
  Thermometer,
  Wind,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { WeatherDashboardCard } from '../components/WeatherDashboardCard'
import {
  generateOutfits,
  getOutfitRecommendations,
  markOutfitWorn,
  setRecommendationFavorite,
  outfitOccasions,
  type OutfitGenerationInput,
  type OutfitRecommendation,
  type OutfitRecommendationsResult,
  type OutfitWeather,
} from '../services/outfits'
import { getWardrobe } from '../services/wardrobe'
import { getApiErrorMessage } from '../utils/apiError'
import './OutfitsPage.css'

const styleOptions = [
  'Casual',
  'Formal',
  'Streetwear',
  'Traditional',
  'Sporty',
  'Smart casual',
  'Business casual',
  'Other',
]

function updateRecommendation(
  recommendation: OutfitRecommendation,
  wornAt: string,
): OutfitRecommendation {
  return { ...recommendation, wornAt }
}

function localDateInputValue(): string {
  const date = new Date()
  const offset = date.getTimezoneOffset()
  return new Date(date.getTime() - offset * 60_000).toISOString().slice(0, 10)
}

function isOutfitOccasion(value: string): value is OutfitGenerationInput['occasion'] {
  return outfitOccasions.some((occasion) => occasion === value)
}

export function OutfitsPage() {
  const queryClient = useQueryClient()
  const [occasion, setOccasion] = useState<OutfitGenerationInput['occasion']>('College')
  const [temperature, setTemperature] = useState('')
  const [rainProbability, setRainProbability] = useState('')
  const [humidity, setHumidity] = useState('')
  const [condition, setCondition] = useState('Clear')
  const [weatherSource, setWeatherSource] = useState<string | null>(null)
  const [preferredColors, setPreferredColors] = useState('')
  const [preferredStyle, setPreferredStyle] = useState('')
  const [formality, setFormality] = useState('')
  const [favoriteItemIds, setFavoriteItemIds] = useState<string[]>([])
  const [generatedRecommendations, setGeneratedRecommendations] = useState<
    OutfitRecommendation[] | null
  >(null)
  const [wornError, setWornError] = useState<string | null>(null)
  const [wearDate, setWearDate] = useState(localDateInputValue)
  const [wearOccasion, setWearOccasion] =
    useState<OutfitGenerationInput['occasion']>('College')
  const [favoriteError, setFavoriteError] = useState<string | null>(null)

  const wardrobeQuery = useQuery({
    queryKey: ['wardrobe', 'outfit-picker'],
    queryFn: () => getWardrobe({ page: 1, limit: 48, sort: 'recent' }),
  })
  const historyQuery = useQuery({
    queryKey: ['outfit-recommendations'],
    queryFn: () => getOutfitRecommendations(),
  })

  const generateMutation = useMutation({
    mutationFn: (input: OutfitGenerationInput) => generateOutfits(input),
    onSuccess: (result) => {
      setGeneratedRecommendations(result.recommendations)
      setWearOccasion(result.recommendations[0]?.occasion ?? occasion)
      setWornError(null)
      void queryClient.invalidateQueries({ queryKey: ['outfit-recommendations'] })
    },
  })
  const wornMutation = useMutation({
    mutationFn: (recommendationId: string) =>
      markOutfitWorn(recommendationId, {
        wornAt: new Date(`${wearDate}T12:00:00`).toISOString(),
        occasion: wearOccasion,
      }),
    onSuccess: ({ id, wornAt }) => {
      setGeneratedRecommendations(
        (current) =>
          current?.map((recommendation) =>
            recommendation.id === id
              ? updateRecommendation(recommendation, wornAt)
              : recommendation,
          ) ?? null,
      )
      queryClient.setQueryData<OutfitRecommendationsResult>(
        ['outfit-recommendations'],
        (current) =>
          current
            ? {
                recommendations: current.recommendations.map((recommendation) =>
                  recommendation.id === id
                    ? updateRecommendation(recommendation, wornAt)
                    : recommendation,
                ),
              }
            : current,
      )
      setWornError(null)
      void queryClient.invalidateQueries({ queryKey: ['analytics-dashboard'] })
    },
    onError: (error) => {
      setWornError(getApiErrorMessage(error, 'Unable to update wear history.'))
    },
  })
  const favoriteMutation = useMutation({
    mutationFn: ({ id, favorite }: { id: string; favorite: boolean }) =>
      setRecommendationFavorite(id, favorite),
    onSuccess: ({ id, isFavorite }) => {
      setGeneratedRecommendations(
        (current) =>
          current?.map((recommendation) =>
            recommendation.id === id ? { ...recommendation, isFavorite } : recommendation,
          ) ?? null,
      )
      queryClient.setQueryData<OutfitRecommendationsResult>(
        ['outfit-recommendations'],
        (current) =>
          current
            ? {
                recommendations: current.recommendations.map((recommendation) =>
                  recommendation.id === id
                    ? { ...recommendation, isFavorite }
                    : recommendation,
                ),
              }
            : current,
      )
      setFavoriteError(null)
      void queryClient.invalidateQueries({ queryKey: ['analytics-dashboard'] })
    },
    onError: (error) => {
      setFavoriteError(getApiErrorMessage(error, 'Unable to update this favorite.'))
    },
  })

  const recommendations =
    generatedRecommendations ?? historyQuery.data?.recommendations ?? []

  function handleGenerate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const input: OutfitGenerationInput = {
      occasion,
      weather: {
        temperatureC: Number(temperature),
        rainProbability: Number(rainProbability),
        humidity: Number(humidity),
        condition,
      },
      preferences: {
        preferredColors: preferredColors
          .split(',')
          .map((color) => color.trim())
          .filter(Boolean),
        ...(preferredStyle ? { preferredStyle } : {}),
        ...(formality ? { formality: Number(formality) } : {}),
        favoriteItemIds,
      },
    }
    generateMutation.mutate(input)
  }

  function applyWeather(weather: OutfitWeather, location: string) {
    setTemperature(String(weather.temperatureC))
    setRainProbability(String(weather.rainProbability))
    setHumidity(String(weather.humidity))
    setCondition(weather.condition)
    setWeatherSource(location)
  }

  const wardrobeItems = wardrobeQuery.data?.items ?? []
  const noWardrobeItems = wardrobeQuery.isSuccess && wardrobeItems.length === 0

  return (
    <main className="outfits-page">
      <header className="outfits-heading">
        <p className="outfits-eyebrow">
          <Sparkles aria-hidden="true" size={14} /> YOUR CLOSET, RECOMPOSED
        </p>
        <h1>
          A good outfit is
          <br />
          <em>already in here.</em>
        </h1>
        <p className="outfits-intro">
          Tell us where you’re headed and what the day feels like. We’ll find considered
          combinations from pieces you already own.
        </p>
      </header>

      <section aria-labelledby="outfit-brief-title" className="outfit-brief">
        <div className="outfit-brief-heading">
          <div>
            <p className="outfits-eyebrow">THE OUTFIT BRIEF</p>
            <h2 id="outfit-brief-title">Set the scene</h2>
          </div>
          <span className="brief-step">01 / 02</span>
        </div>

        <WeatherDashboardCard onApplyWeather={applyWeather} />

        {noWardrobeItems ? (
          <div className="outfits-empty-wardrobe">
            <Shirt aria-hidden="true" size={24} />
            <div>
              <strong>Your closet is ready for its first look.</strong>
              <p>Add a few pieces to get recommendations made just for you.</p>
              <Link to="/wardrobe">
                Open my wardrobe <ArrowRight aria-hidden="true" size={14} />
              </Link>
            </div>
          </div>
        ) : (
          <form className="outfit-brief-form" onSubmit={handleGenerate}>
            <div className="outfit-form-section">
              <label>
                Occasion
                <select
                  onChange={(event) => {
                    if (isOutfitOccasion(event.currentTarget.value)) {
                      setOccasion(event.currentTarget.value)
                    }
                  }}
                  value={occasion}
                >
                  {outfitOccasions.map((value) => (
                    <option key={value}>{value}</option>
                  ))}
                </select>
              </label>
              <div className="outfit-field-label">
                Today’s weather
                <small>
                  {weatherSource
                    ? `Filled from ${weatherSource}`
                    : 'Use live weather or enter it manually'}
                </small>
              </div>
              <div className="outfit-weather-fields">
                <label>
                  <span>
                    <Thermometer aria-hidden="true" size={14} /> Temperature
                  </span>
                  <input
                    max={60}
                    min={-50}
                    onChange={(event) => {
                      setTemperature(event.target.value)
                      setWeatherSource(null)
                    }}
                    placeholder="18"
                    required
                    type="number"
                    value={temperature}
                  />
                  <small>°C</small>
                </label>
                <label>
                  <span>
                    <CloudRain aria-hidden="true" size={14} /> Rain chance
                  </span>
                  <input
                    max={100}
                    min={0}
                    onChange={(event) => {
                      setRainProbability(event.target.value)
                      setWeatherSource(null)
                    }}
                    placeholder="10"
                    required
                    type="number"
                    value={rainProbability}
                  />
                  <small>%</small>
                </label>
                <label>
                  <span>
                    <Wind aria-hidden="true" size={14} /> Humidity
                  </span>
                  <input
                    max={100}
                    min={0}
                    onChange={(event) => {
                      setHumidity(event.target.value)
                      setWeatherSource(null)
                    }}
                    placeholder="45"
                    required
                    type="number"
                    value={humidity}
                  />
                  <small>%</small>
                </label>
              </div>
              <label>
                Weather condition
                <input
                  maxLength={40}
                  onChange={(event) => {
                    setCondition(event.target.value)
                    setWeatherSource(null)
                  }}
                  placeholder="e.g. Clear, Light rain"
                  required
                  value={condition}
                />
              </label>
            </div>

            <div className="outfit-form-section">
              <p className="outfit-field-label">
                Your preferences <small>All optional</small>
              </p>
              <label>
                Colors you reach for
                <input
                  onChange={(event) => setPreferredColors(event.target.value)}
                  placeholder="e.g. navy, cream, olive"
                  value={preferredColors}
                />
              </label>
              <div className="outfit-preference-row">
                <label>
                  Style
                  <select
                    onChange={(event) => setPreferredStyle(event.target.value)}
                    value={preferredStyle}
                  >
                    <option value="">Any style</option>
                    {styleOptions.map((value) => (
                      <option key={value}>{value}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Formality
                  <select
                    onChange={(event) => setFormality(event.target.value)}
                    value={formality}
                  >
                    <option value="">Occasion-led</option>
                    {[1, 2, 3, 4, 5].map((value) => (
                      <option key={value} value={value}>
                        {value} / 5
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <label>
                Favorite pieces
                <select
                  multiple
                  onChange={(event) =>
                    setFavoriteItemIds(
                      Array.from(
                        event.currentTarget.selectedOptions,
                        (option) => option.value,
                      ),
                    )
                  }
                  size={Math.min(5, Math.max(2, wardrobeItems.length))}
                  value={favoriteItemIds}
                >
                  {wardrobeItems.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name} · {item.category}
                    </option>
                  ))}
                </select>
                <small className="outfit-field-hint">
                  Select one or more pieces to give them a little extra weight.
                </small>
              </label>
            </div>

            {generateMutation.isError && (
              <p className="outfit-error" role="alert">
                {getApiErrorMessage(
                  generateMutation.error,
                  'We couldn’t make a look from those details. Please try again.',
                )}
              </p>
            )}
            {wardrobeQuery.isError && (
              <p className="outfit-error" role="alert">
                {getApiErrorMessage(wardrobeQuery.error, 'Unable to load your wardrobe.')}
              </p>
            )}
            <div className="outfit-generate-row">
              <span>
                <Sun aria-hidden="true" size={15} /> Built from your own wardrobe
              </span>
              <button
                className="outfit-generate-button"
                disabled={generateMutation.isPending || wardrobeQuery.isLoading}
                type="submit"
              >
                {generateMutation.isPending ? (
                  <>
                    <span className="outfit-spinner" /> Finding your looks…
                  </>
                ) : (
                  <>
                    Find my outfits <ArrowRight aria-hidden="true" size={15} />
                  </>
                )}
              </button>
            </div>
          </form>
        )}
      </section>

      <section aria-labelledby="outfit-results-title" className="outfit-results">
        <div className="outfit-results-heading">
          <div>
            <p className="outfits-eyebrow">THE CONSIDERED EDIT</p>
            <h2 id="outfit-results-title">
              {generatedRecommendations ? 'Made for today' : 'Your recent looks'}
            </h2>
          </div>
          {recommendations.length > 0 && (
            <span className="outfit-result-count">
              {recommendations.length} {recommendations.length === 1 ? 'look' : 'looks'}
            </span>
          )}
        </div>
        {recommendations.length > 0 && (
          <div className="outfit-history-controls">
            <label>
              Wear date
              <input
                max={localDateInputValue()}
                onChange={(event) => setWearDate(event.target.value)}
                type="date"
                value={wearDate}
              />
            </label>
            <label>
              Wear occasion
              <select
                onChange={(event) => {
                  if (isOutfitOccasion(event.currentTarget.value)) {
                    setWearOccasion(event.currentTarget.value)
                  }
                }}
                value={wearOccasion}
              >
                {outfitOccasions.map((value) => (
                  <option key={value}>{value}</option>
                ))}
              </select>
            </label>
            <span>Use these details when recording any look below.</span>
          </div>
        )}
        {favoriteError && (
          <p className="outfit-error" role="alert">
            {favoriteError}
          </p>
        )}

        {historyQuery.isLoading && !generatedRecommendations ? (
          <div className="outfit-loading" role="status">
            <span className="outfit-spinner" /> Gathering your recent looks…
          </div>
        ) : historyQuery.isError && !generatedRecommendations ? (
          <p className="outfit-error" role="alert">
            {getApiErrorMessage(historyQuery.error, 'Unable to load your recent looks.')}
          </p>
        ) : recommendations.length === 0 ? (
          <div className="outfit-empty-results">
            <span className="empty-sunmark">
              <Sun aria-hidden="true" size={22} />
            </span>
            <h3>A fresh combination is waiting.</h3>
            <p>Set the scene above and we’ll look through your wardrobe.</p>
          </div>
        ) : (
          <div className="outfit-recommendation-grid">
            {recommendations.map((recommendation, index) => (
              <article className="outfit-card" key={recommendation.id}>
                <div className="outfit-card-topline">
                  <span className="outfit-look-number">
                    LOOK {String(index + 1).padStart(2, '0')}
                  </span>
                  <span
                    aria-label={`${recommendation.score} out of 100`}
                    className="outfit-score"
                  >
                    {recommendation.score}
                    <small>/100</small>
                  </span>
                  <button
                    aria-label={`${recommendation.isFavorite ? 'Remove' : 'Add'} ${recommendation.occasion} outfit ${recommendation.isFavorite ? 'from' : 'to'} favorites`}
                    aria-pressed={recommendation.isFavorite}
                    className={`outfit-favorite-button${recommendation.isFavorite ? ' is-favorite' : ''}`}
                    disabled={favoriteMutation.isPending}
                    onClick={() =>
                      favoriteMutation.mutate({
                        id: recommendation.id,
                        favorite: !recommendation.isFavorite,
                      })
                    }
                    type="button"
                  >
                    <Heart aria-hidden="true" size={16} />
                  </button>
                </div>
                <div className="outfit-item-images">
                  {recommendation.items.map((item) => (
                    <div className="outfit-item-image" key={item.id}>
                      <img alt={item.name} loading="lazy" src={item.imageUrl} />
                    </div>
                  ))}
                </div>
                <div className="outfit-card-content">
                  <div className="outfit-card-tags">
                    <span>{recommendation.occasion}</span>
                    <span>{recommendation.colorHarmony.type}</span>
                  </div>
                  <div className="outfit-item-list">
                    {recommendation.items.map((item) => (
                      <span key={item.id}>
                        <strong>{item.name}</strong>
                        <small>
                          {item.category} · {item.primaryColor}
                        </small>
                      </span>
                    ))}
                  </div>
                  <p className="outfit-harmony-copy">
                    {recommendation.colorHarmony.explanation}
                  </p>
                  <div className="outfit-suitability">
                    <p>
                      <strong>Occasion</strong> {recommendation.occasionSuitability}
                    </p>
                    <p>
                      <strong>Weather</strong> {recommendation.weatherSuitability}
                    </p>
                  </div>
                  <div className="outfit-tips">
                    <div className="outfit-tips-heading">
                      <Sparkles aria-hidden="true" size={13} />
                      Styling notes
                      <span>
                        {recommendation.stylingTipsSource === 'ai'
                          ? 'AI EDIT'
                          : 'WARDROBE LOGIC'}
                      </span>
                    </div>
                    <ul>
                      {recommendation.stylingTips.map((tip) => (
                        <li key={tip}>{tip}</li>
                      ))}
                    </ul>
                  </div>
                  {wornError && (
                    <p className="outfit-error" role="alert">
                      {wornError}
                    </p>
                  )}
                  <button
                    className={`outfit-worn-button${recommendation.wornAt ? ' is-worn' : ''}`}
                    disabled={wornMutation.isPending || !wearDate}
                    onClick={() => {
                      setWornError(null)
                      wornMutation.mutate(recommendation.id)
                    }}
                    type="button"
                  >
                    <Check aria-hidden="true" size={14} />
                    {recommendation.wornAt
                      ? 'Record another wear'
                      : wornMutation.isPending
                        ? 'Saving…'
                        : 'Mark as worn'}
                  </button>
                  {recommendation.wornAt && (
                    <small className="outfit-last-worn">
                      Last recorded {new Date(recommendation.wornAt).toLocaleDateString()}
                    </small>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </main>
  )
}
