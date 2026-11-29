// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  getAnalyticsDashboard: vi.fn(),
}))

vi.mock('../services/analytics.js', () => ({
  getAnalyticsDashboard: mocks.getAnalyticsDashboard,
}))

import { AnalyticsPage } from './AnalyticsPage.js'

function renderPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <AnalyticsPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('wardrobe analytics dashboard', () => {
  beforeEach(() => {
    mocks.getAnalyticsDashboard.mockResolvedValue({
      overview: {
        totalWardrobeItems: 2,
        totalSavedOutfits: 1,
        totalFavoriteOutfits: 2,
        totalWearEvents: 3,
        wardrobeUtilizationPercent: 50,
      },
      wardrobe: {
        totalItems: 2,
        categoryDistribution: [{ category: 'Shirts', count: 2 }],
        colorDistribution: [{ color: 'Navy', count: 2 }],
        wardrobeUtilizationPercent: 50,
      },
      usage: {
        mostUsedItems: [
          {
            id: 'item-1',
            name: 'Navy shirt',
            category: 'Shirts',
            imageUrl: 'https://images.example.test/navy.webp',
            primaryColor: 'Navy',
            wearCount: 3,
            lastWornAt: '2026-11-27T10:00:00.000Z',
          },
        ],
        leastUsedItems: [],
        forgottenItems: [],
        forgottenAfterDays: 90,
        recentHistory: [
          {
            id: 'wear-1',
            name: 'Office edit',
            source: 'custom',
            occasion: 'Office',
            wornAt: '2026-11-27T10:00:00.000Z',
            itemCount: 2,
          },
        ],
        totalWearEvents: 3,
        wardrobeUtilizationPercent: 50,
      },
    })
  })

  it('renders user metrics, wear rankings, and recent outfit history', async () => {
    renderPage()

    expect(await screen.findByText(/wardrobe utilization/i)).toBeTruthy()
    expect(screen.getByText('50%')).toBeTruthy()
    expect(screen.getByText('Navy shirt')).toBeTruthy()
    expect(screen.getByText('Office edit')).toBeTruthy()
    expect(screen.getByText('Pieces by category')).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Outfit history' })).toBeTruthy()
  })

  it('provides an add-to-wardrobe path when the closet is empty', async () => {
    mocks.getAnalyticsDashboard.mockResolvedValueOnce({
      overview: {
        totalWardrobeItems: 0,
        totalSavedOutfits: 0,
        totalFavoriteOutfits: 0,
        totalWearEvents: 0,
        wardrobeUtilizationPercent: 0,
      },
      wardrobe: {
        totalItems: 0,
        categoryDistribution: [],
        colorDistribution: [],
        wardrobeUtilizationPercent: 0,
      },
      usage: {
        mostUsedItems: [],
        leastUsedItems: [],
        forgottenItems: [],
        forgottenAfterDays: 90,
        recentHistory: [],
        totalWearEvents: 0,
        wardrobeUtilizationPercent: 0,
      },
    })

    renderPage()

    expect(
      await screen.findByRole('heading', {
        name: 'Your story starts with a few pieces.',
      }),
    ).toBeTruthy()
    expect(
      screen.getByRole('link', { name: 'Open my wardrobe' }).getAttribute('href'),
    ).toBe('/wardrobe')
  })
})
