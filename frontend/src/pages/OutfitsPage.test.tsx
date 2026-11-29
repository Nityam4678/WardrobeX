// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  generateOutfits: vi.fn(),
  getOutfitRecommendations: vi.fn(),
  markOutfitWorn: vi.fn(),
  setRecommendationFavorite: vi.fn(),
  getWardrobe: vi.fn(),
}))

vi.mock('../services/outfits.js', () => ({
  generateOutfits: mocks.generateOutfits,
  getOutfitRecommendations: mocks.getOutfitRecommendations,
  markOutfitWorn: mocks.markOutfitWorn,
  setRecommendationFavorite: mocks.setRecommendationFavorite,
  outfitOccasions: [
    'College',
    'Office',
    'Party',
    'Date',
    'Wedding',
    'Casual outing',
    'Travel',
    'Gym',
  ],
}))
vi.mock('../services/wardrobe.js', () => ({
  getWardrobe: mocks.getWardrobe,
}))

import { OutfitsPage } from './OutfitsPage.js'

const recommendation = {
  id: 'recommendation-1',
  occasion: 'Office',
  weather: {
    temperatureC: 20,
    rainProbability: 10,
    humidity: 45,
    condition: 'Clear',
  },
  preferences: {
    preferredColors: [],
  },
  items: [
    {
      id: 'shirt-1',
      name: 'Blue shirt',
      category: 'Shirts',
      imageUrl: 'https://images.example.test/shirt.webp',
      primaryColor: 'Blue',
      style: 'Business casual',
      formalityScore: 4,
    },
    {
      id: 'trousers-1',
      name: 'Black trousers',
      category: 'Trousers',
      imageUrl: 'https://images.example.test/trousers.webp',
      primaryColor: 'Black',
      style: 'Business casual',
      formalityScore: 4,
    },
    {
      id: 'shoes-1',
      name: 'Leather shoes',
      category: 'Shoes',
      imageUrl: 'https://images.example.test/shoes.webp',
      primaryColor: 'Brown',
      style: 'Business casual',
      formalityScore: 4,
    },
  ],
  score: 91,
  colorHarmony: {
    type: 'neutral',
    explanation: 'Neutral accents keep the palette balanced.',
  },
  occasionSuitability: 'Picked for office.',
  weatherSuitability: 'Suitable for 20°C.',
  stylingTips: ['Keep the shirt tucked for a polished finish.'],
  stylingTipsSource: 'ai',
  isFavorite: false,
  wornAt: null,
  createdAt: '2026-11-27T10:00:00.000Z',
}

function renderPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <OutfitsPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('outfit recommendation page', () => {
  beforeEach(() => {
    mocks.getWardrobe.mockResolvedValue({
      items: [
        {
          id: 'shirt-1',
          name: 'Blue shirt',
          category: 'Shirts',
          imageUrl: 'https://images.example.test/shirt.webp',
        },
      ],
      pagination: { page: 1, limit: 48, total: 1, pages: 1 },
      stats: { total: 1, categories: [] },
    })
    mocks.getOutfitRecommendations.mockResolvedValue({ recommendations: [] })
    mocks.generateOutfits.mockResolvedValue({ recommendations: [recommendation] })
    mocks.markOutfitWorn.mockResolvedValue({
      id: recommendation.id,
      wornAt: '2026-11-27T11:00:00.000Z',
      occasion: 'Office',
    })
  })

  it('submits the brief, displays a recommendation, and records when it was worn', async () => {
    renderPage()

    fireEvent.change(screen.getByLabelText(/temperature/i), {
      target: { value: '20' },
    })
    fireEvent.change(screen.getByLabelText(/rain chance/i), {
      target: { value: '10' },
    })
    fireEvent.change(screen.getByLabelText(/humidity/i), {
      target: { value: '45' },
    })
    fireEvent.change(screen.getByLabelText('Occasion'), {
      target: { value: 'Office' },
    })
    const generateButton = screen.getByRole('button', { name: /find my outfits/i })
    await waitFor(() =>
      expect((generateButton as HTMLButtonElement).disabled).toBe(false),
    )
    fireEvent.click(generateButton)

    expect(await screen.findByText('91')).toBeTruthy()
    expect(mocks.generateOutfits).toHaveBeenCalledWith({
      occasion: 'Office',
      weather: {
        temperatureC: 20,
        rainProbability: 10,
        humidity: 45,
        condition: 'Clear',
      },
      preferences: {
        preferredColors: [],
        favoriteItemIds: [],
      },
    })

    fireEvent.click(screen.getByRole('button', { name: /mark as worn/i }))
    await waitFor(() =>
      expect(mocks.markOutfitWorn).toHaveBeenCalledWith(
        recommendation.id,
        expect.objectContaining({
          occasion: 'Office',
          wornAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/),
        }),
      ),
    )
    expect(
      await screen.findByRole('button', { name: /record another wear/i }),
    ).toBeTruthy()
  })
})
