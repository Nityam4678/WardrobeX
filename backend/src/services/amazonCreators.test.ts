import { afterEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  env: {
    AMAZON_CREATORS_CLIENT_ID: 'test-client-id',
    AMAZON_CREATORS_CLIENT_SECRET: 'test-client-secret',
    AMAZON_CREATORS_PARTNER_TAG: 'wardrobex-21',
    AMAZON_CREATORS_TOKEN_REGION: 'EU',
  },
  configured: true,
}))

vi.mock('../config/env.js', () => ({
  env: mocks.env,
  get amazonCreatorsConfigured() {
    return mocks.configured
  },
}))

import { AppError } from '../utils/AppError.js'
import { searchAmazonProducts } from './amazonCreators.js'

const searchInput = {
  keywords: 'green smart casual footwear',
  searchIndex: 'Shoes',
  minPrice: 500,
  maxPrice: 2500,
  brand: 'Example Brand',
}

function providerResponse() {
  return {
    itemsResult: {
      items: [
        {
          asin: 'B000000001',
          detailPageURL:
            'https://www.amazon.in/dp/B000000001?tag=wardrobex-21&linkCode=ogi',
          images: {
            primary: { large: { url: 'https://m.media-amazon.com/images/item.jpg' } },
          },
          itemInfo: {
            title: { displayValue: 'Green casual shoes' },
            byLineInfo: { brand: { displayValue: 'Example Brand' } },
          },
          offersV2: {
            listings: [
              {
                availability: { type: 'IN_STOCK' },
                price: {
                  money: {
                    amount: 1499,
                    currency: 'INR',
                    displayAmount: '₹1,499.00',
                  },
                },
              },
            ],
          },
        },
        {
          asin: 'B000000002',
          detailPageURL: 'https://www.amazon.in/dp/B000000002?tag=wardrobex-21',
          itemInfo: {
            title: { displayValue: 'Unpriced shoes' },
            byLineInfo: { brand: { displayValue: 'Example Brand' } },
          },
          offersV2: null,
        },
        {
          asin: 'B000000003',
          detailPageURL: 'https://www.amazon.in/dp/B000000003?tag=wardrobex-21',
          images: {
            primary: { large: { url: 'https://m.media-amazon.com/images/item.jpg' } },
          },
          itemInfo: {
            title: { displayValue: 'Unbranded shoes' },
          },
          offersV2: {
            listings: [
              {
                availability: { type: 'IN_STOCK' },
                price: { money: { amount: 1200, currency: 'INR' } },
              },
            ],
          },
        },
        {
          asin: 'B000000004',
          detailPageURL: 'https://www.amazon.in/dp/B000000004?tag=wardrobex-21',
          images: {
            primary: { large: { url: 'https://m.media-amazon.com/images/item.jpg' } },
          },
          itemInfo: {
            title: { displayValue: 'Out of stock shoes' },
            byLineInfo: { brand: { displayValue: 'Example Brand' } },
          },
          offersV2: {
            listings: [
              {
                availability: { type: 'OUT_OF_STOCK' },
                price: { money: { amount: 1200, currency: 'INR' } },
              },
            ],
          },
        },
        {
          asin: 'B000000005',
          detailPageURL: 'https://example.test/dp/B000000005?tag=wardrobex-21',
          images: {
            primary: { large: { url: 'https://m.media-amazon.com/images/item.jpg' } },
          },
          itemInfo: {
            title: { displayValue: 'Untrusted link shoes' },
            byLineInfo: { brand: { displayValue: 'Example Brand' } },
          },
          offersV2: {
            listings: [
              {
                availability: { type: 'IN_STOCK' },
                price: { money: { amount: 1200, currency: 'INR' } },
              },
            ],
          },
        },
      ],
    },
  }
}

afterEach(() => {
  mocks.configured = true
  mocks.env.AMAZON_CREATORS_CLIENT_ID = `test-client-${crypto.randomUUID()}`
  vi.unstubAllGlobals()
})

describe('Amazon Creators API client', () => {
  it('sends an India marketplace search and only returns listings with verified product details', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ access_token: 'test-token', expires_in: 3600 }), {
          status: 200,
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify(providerResponse()), { status: 200 }),
      )
    vi.stubGlobal('fetch', fetchMock)

    const result = await searchAmazonProducts(searchInput)
    const tokenBody = JSON.parse(fetchMock.mock.calls[0]?.[1]?.body as string) as {
      client_id: string
      scope: string
    }
    const requestUrl = fetchMock.mock.calls[1]?.[0]
    const requestOptions = fetchMock.mock.calls[1]?.[1]
    const searchBody = JSON.parse(requestOptions?.body as string) as Record<
      string,
      unknown
    >

    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe(
      'https://api.amazon.co.uk/auth/o2/token',
    )
    expect(tokenBody).toMatchObject({
      client_id: mocks.env.AMAZON_CREATORS_CLIENT_ID,
      scope: 'creatorsapi::default',
    })
    expect(requestUrl).toBe('https://creatorsapi.amazon/catalog/v1/searchItems')
    expect(searchBody).toMatchObject({
      keywords: 'green smart casual footwear',
      searchIndex: 'Shoes',
      marketplace: 'www.amazon.in',
      currencyOfPreference: 'INR',
      partnerTag: 'wardrobex-21',
      brand: 'Example Brand',
      minPrice: 50000,
      maxPrice: 250000,
    })
    expect(result.products).toEqual([
      expect.objectContaining({
        id: 'B000000001',
        name: 'Green casual shoes',
        brand: 'Example Brand',
        imageUrl: 'https://m.media-amazon.com/images/item.jpg',
        productUrl: 'https://www.amazon.in/dp/B000000001?tag=wardrobex-21&linkCode=ogi',
        price: { amount: 1499, currency: 'INR', displayAmount: '₹1,499.00' },
        availability: 'IN_STOCK',
      }),
    ])
  })

  it('returns an explicit unconfigured result without making provider requests', async () => {
    mocks.configured = false
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)

    await expect(searchAmazonProducts(searchInput)).rejects.toMatchObject({
      statusCode: 503,
      message: expect.stringContaining('Amazon Creators API'),
    })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('surfaces provider errors instead of fabricating catalog results', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ access_token: 'test-token', expires_in: 3600 }), {
          status: 200,
        }),
      )
      .mockResolvedValueOnce(new Response('provider error', { status: 503 }))
    vi.stubGlobal('fetch', fetchMock)

    await expect(searchAmazonProducts(searchInput)).rejects.toBeInstanceOf(AppError)
  })
})
