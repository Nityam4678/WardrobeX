// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  createCustomOutfit: vi.fn(),
  deleteCustomOutfit: vi.fn(),
  getCustomOutfit: vi.fn(),
  getCustomOutfits: vi.fn(),
  getWardrobe: vi.fn(),
  updateCustomOutfit: vi.fn(),
}))

vi.mock('../services/outfits.js', () => ({
  createCustomOutfit: mocks.createCustomOutfit,
  customOutfitSlotNames: ['top', 'bottom', 'outerwear', 'footwear', 'accessories'],
  deleteCustomOutfit: mocks.deleteCustomOutfit,
  getCustomOutfit: mocks.getCustomOutfit,
  getCustomOutfits: mocks.getCustomOutfits,
  updateCustomOutfit: mocks.updateCustomOutfit,
}))
vi.mock('../services/wardrobe.js', () => ({
  getWardrobe: mocks.getWardrobe,
}))

import { OutfitBuilderPage } from './OutfitBuilderPage.js'

const wardrobeItems = [
  {
    id: 'shirt-1',
    name: 'Blue shirt',
    category: 'Shirts',
    imageUrl: 'https://images.example.test/shirt.webp',
    primaryColor: 'Blue',
    secondaryColors: [],
    formalityScore: 2,
  },
  {
    id: 'jeans-1',
    name: 'Black jeans',
    category: 'Jeans',
    imageUrl: 'https://images.example.test/jeans.webp',
    primaryColor: 'Black',
    secondaryColors: [],
    formalityScore: 2,
  },
  {
    id: 'sneakers-1',
    name: 'White sneakers',
    category: 'Sneakers',
    imageUrl: 'https://images.example.test/sneakers.webp',
    primaryColor: 'White',
    secondaryColors: [],
    formalityScore: 2,
  },
]

function renderPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <OutfitBuilderPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('outfit builder page', () => {
  beforeEach(() => {
    mocks.getWardrobe.mockResolvedValue({
      items: wardrobeItems,
      pagination: { page: 1, limit: 48, total: wardrobeItems.length, pages: 1 },
      stats: { total: wardrobeItems.length, categories: [] },
    })
    mocks.getCustomOutfits.mockResolvedValue({ outfits: [] })
    mocks.createCustomOutfit.mockResolvedValue({
      id: 'saved-outfit-1',
      name: 'Weekend look',
      score: 90,
      slots: {},
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    })
    mocks.deleteCustomOutfit.mockResolvedValue(undefined)
    mocks.updateCustomOutfit.mockResolvedValue({})
  })

  it('adds and removes wardrobe pieces, updates its score, and saves the composition', async () => {
    renderPage()

    fireEvent.click(
      await screen.findByRole('button', { name: 'Add Blue shirt to outfit' }),
    )
    fireEvent.click(screen.getByRole('button', { name: 'Add Black jeans to outfit' }))
    fireEvent.click(screen.getByRole('button', { name: 'Add White sneakers to outfit' }))

    const meter = screen.getByRole('meter', {
      name: 'Outfit compatibility 71 out of 100',
    })
    expect(meter.getAttribute('aria-valuenow')).toBe('71')
    expect(
      within(screen.getByRole('region', { name: 'Top outfit slot' })).getByText(
        'Blue shirt',
      ),
    ).toBeTruthy()

    fireEvent.change(screen.getByLabelText('Outfit name'), {
      target: { value: 'Weekend look' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Save outfit' }))

    expect(await screen.findByText('Your outfit is saved.')).toBeTruthy()
    expect(mocks.createCustomOutfit).toHaveBeenCalledWith({
      name: 'Weekend look',
      slots: {
        top: 'shirt-1',
        bottom: 'jeans-1',
        outerwear: null,
        footwear: 'sneakers-1',
        accessories: null,
      },
    })

    fireEvent.click(screen.getByRole('button', { name: 'Remove Blue shirt from Top' }))
    expect(screen.getByRole('meter').getAttribute('aria-valuenow')).toBe('35')
  })
})
