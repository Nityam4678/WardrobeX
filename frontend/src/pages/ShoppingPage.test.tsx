// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  findMissingItems: vi.fn(),
  getShoppingRecommendations: vi.fn(),
  getWardrobe: vi.fn(),
}))

vi.mock('../services/shopping.js', () => ({
  findMissingItems: mocks.findMissingItems,
  getShoppingRecommendations: mocks.getShoppingRecommendations,
}))
vi.mock('../services/wardrobe.js', () => ({
  getWardrobe: mocks.getWardrobe,
}))

import { ShoppingPage } from './ShoppingPage.js'

const recommendation = {
  id: 'match-1',
  itemIds: ['shirt-1', 'trousers-1'],
  catalogStatus: 'ready' as const,
  suggestions: [
    {
      slot: 'footwear' as const,
      label: 'Footwear',
      searchTerms: 'Green Smart casual shoes',
      suggestedColor: 'Green',
      suggestedStyle: 'Smart casual',
      whyItMatches: 'A green smart casual shoes completes the look.',
      closetAlternativeCount: 0,
      status: 'shopping' as const,
      products: [
        {
          id: 'B000000001',
          name: 'Green casual shoes',
          brand: 'Example Brand',
          imageUrl: 'https://m.media-amazon.com/images/item.jpg',
          productUrl: 'https://www.amazon.in/dp/B000000001?tag=wardrobex-21&linkCode=ogi',
          price: {
            amount: 1499,
            currency: 'INR' as const,
            displayAmount: '₹1,499.00',
          },
          availability: 'IN_STOCK' as const,
        },
      ],
    },
  ],
  createdAt: '2026-07-14T10:00:00.000Z',
  expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
}

function renderPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <ShoppingPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('shopping recommendations page', () => {
  beforeEach(() => {
    mocks.getWardrobe.mockResolvedValue({
      items: [
        {
          id: 'shirt-1',
          name: 'Blue cotton shirt',
          category: 'Shirts',
          imageUrl: 'https://images.example.test/shirt.webp',
          primaryColor: 'Blue',
        },
      ],
      pagination: { page: 1, limit: 48, total: 1, pages: 1 },
      stats: { total: 1, categories: [] },
    })
    mocks.getShoppingRecommendations.mockResolvedValue({ recommendations: [] })
    mocks.findMissingItems.mockResolvedValue(recommendation)
  })

  it('analyzes selected wardrobe pieces and renders verified catalog product details', async () => {
    renderPage()

    fireEvent.click(await screen.findByRole('button', { name: /blue cotton shirt/i }))
    fireEvent.change(screen.getByLabelText('Brand'), {
      target: { value: 'Example Brand' },
    })
    fireEvent.change(screen.getByLabelText(/maximum budget/i), {
      target: { value: '2500' },
    })
    fireEvent.click(screen.getByRole('button', { name: /find missing pieces/i }))

    expect(await screen.findByText('Green casual shoes')).toBeTruthy()
    expect(screen.getByText('Example Brand')).toBeTruthy()
    expect(screen.getByText('₹1,499.00')).toBeTruthy()
    expect(
      screen
        .getByRole('link', { name: /view green casual shoes on amazon india/i })
        .getAttribute('href'),
    ).toContain('amazon.in')
    expect(mocks.findMissingItems.mock.calls[0]?.[0]).toEqual({
      itemIds: ['shirt-1'],
      brand: 'Example Brand',
      maxPrice: 2500,
    })
  })

  it('explains unavailable catalog access without rendering sample products', async () => {
    mocks.findMissingItems.mockResolvedValue({
      ...recommendation,
      catalogStatus: 'not_configured',
      catalogMessage:
        'Amazon Creators API is not configured. Add eligible credentials to the backend.',
      suggestions: [
        {
          ...recommendation.suggestions[0],
          status: 'catalog_unavailable',
          products: [],
        },
      ],
    })
    renderPage()

    fireEvent.click(await screen.findByRole('button', { name: /blue cotton shirt/i }))
    fireEvent.click(screen.getByRole('button', { name: /find missing pieces/i }))

    expect(await screen.findByText(/amazon creators api is not configured/i)).toBeTruthy()
    expect(screen.queryByText('Green casual shoes')).toBeNull()
  })
})

afterEach(cleanup)
