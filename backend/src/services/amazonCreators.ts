import { z } from 'zod'
import { amazonCreatorsConfigured, env } from '../config/env.js'
import { AppError } from '../utils/AppError.js'

export interface AmazonProductSearch {
  keywords: string
  searchIndex: 'Apparel' | 'Shoes'
  brand?: string
  minPrice?: number
  maxPrice?: number
}

export interface AmazonCatalogProduct {
  id: string
  name: string
  brand: string
  imageUrl: string
  productUrl: string
  price: {
    amount: number
    currency: 'INR'
    displayAmount: string
  }
  availability: 'IN_STOCK' | 'IN_STOCK_SCARCE' | 'LEADTIME'
}

const displayValueSchema = z
  .object({ displayValue: z.string().trim().min(1) })
  .passthrough()
const availabilitySchema = z.enum(['IN_STOCK', 'IN_STOCK_SCARCE', 'LEADTIME'])
const amazonImageDomains = ['amazon.com', 'media-amazon.com', 'images-amazon.com']

const productSchema = z
  .object({
    asin: z.string().trim().min(1).optional(),
    detailPageURL: z.string().url().optional(),
    images: z
      .object({
        primary: z
          .object({
            large: z.object({ url: z.string().url() }).passthrough().optional(),
            medium: z.object({ url: z.string().url() }).passthrough().optional(),
          })
          .passthrough()
          .optional(),
      })
      .passthrough()
      .optional(),
    itemInfo: z
      .object({
        title: displayValueSchema.optional(),
        byLineInfo: z
          .object({ brand: displayValueSchema.optional() })
          .passthrough()
          .optional(),
      })
      .passthrough()
      .optional(),
    offersV2: z
      .object({
        listings: z
          .array(
            z
              .object({
                availability: z
                  .object({ type: availabilitySchema })
                  .passthrough()
                  .optional(),
                price: z
                  .object({
                    money: z
                      .object({
                        amount: z.number().finite().positive(),
                        currency: z.string(),
                        displayAmount: z.string().trim().min(1).optional(),
                      })
                      .passthrough()
                      .optional(),
                  })
                  .passthrough()
                  .optional(),
              })
              .passthrough(),
          )
          .optional(),
      })
      .passthrough()
      .nullable()
      .optional(),
  })
  .passthrough()

const searchResponseSchema = z
  .object({
    itemsResult: z.object({ items: z.array(z.unknown()) }).passthrough(),
  })
  .passthrough()

const tokenResponseSchema = z.object({
  access_token: z.string().min(1),
  expires_in: z.number().positive(),
})

const tokenEndpoints = {
  EU: 'https://api.amazon.co.uk/auth/o2/token',
  NA: 'https://api.amazon.com/auth/o2/token',
  FE: 'https://api.amazon.co.jp/auth/o2/token',
} as const

const catalogEndpoint = 'https://creatorsapi.amazon/catalog/v1/searchItems'
const resources = [
  'images.primary.large',
  'images.primary.medium',
  'itemInfo.title',
  'itemInfo.byLineInfo',
  'offersV2.listings.availability',
  'offersV2.listings.price',
]

let cachedToken: { key: string; value: string; expiresAt: number } | null = null
let tokenRequest: Promise<string> | null = null

function providerError(): AppError {
  return new AppError(
    502,
    'Amazon India could not return live product data. Please try again later.',
  )
}

function safeAmazonProductUrl(value: string | undefined): string | null {
  if (!value) return null
  try {
    const url = new URL(value)
    if (
      url.protocol !== 'https:' ||
      !['amazon.in', 'www.amazon.in'].includes(url.hostname) ||
      url.username.length > 0 ||
      url.password.length > 0 ||
      url.searchParams.get('tag') !== env.AMAZON_CREATORS_PARTNER_TAG
    ) {
      return null
    }
    return url.toString()
  } catch {
    return null
  }
}

function safeAmazonImageUrl(value: string | undefined): string | null {
  if (!value) return null
  try {
    const url = new URL(value)
    if (
      url.protocol !== 'https:' ||
      !amazonImageDomains.some(
        (domain) => url.hostname === domain || url.hostname.endsWith(`.${domain}`),
      )
    ) {
      return null
    }
    return url.toString()
  } catch {
    return null
  }
}

function toCatalogProduct(
  value: unknown,
  search: AmazonProductSearch,
): AmazonCatalogProduct | null {
  const parsed = productSchema.safeParse(value)
  if (!parsed.success) return null
  const product = parsed.data
  const id = product.asin
  const name = product.itemInfo?.title?.displayValue
  const brand = product.itemInfo?.byLineInfo?.brand?.displayValue
  const productUrl = safeAmazonProductUrl(product.detailPageURL)
  const imageUrl = safeAmazonImageUrl(
    product.images?.primary?.large?.url ?? product.images?.primary?.medium?.url,
  )
  if (!id || !name || !brand || !productUrl || !imageUrl) return null
  if (
    search.brand &&
    !brand.toLocaleLowerCase().includes(search.brand.toLocaleLowerCase())
  ) {
    return null
  }

  const listing = product.offersV2?.listings?.find((offer) => {
    const money = offer.price?.money
    const amount = money?.amount
    return Boolean(
      offer.availability?.type &&
      amount &&
      money?.currency === 'INR' &&
      (search.minPrice === undefined || amount >= search.minPrice) &&
      (search.maxPrice === undefined || amount <= search.maxPrice),
    )
  })
  const money = listing?.price?.money
  const availability = listing?.availability?.type
  if (!money || !availability) return null

  return {
    id,
    name,
    brand,
    imageUrl,
    productUrl,
    price: {
      amount: money.amount,
      currency: 'INR',
      displayAmount:
        money.displayAmount ??
        new Intl.NumberFormat('en-IN', {
          style: 'currency',
          currency: 'INR',
        }).format(money.amount),
    },
    availability,
  }
}

async function fetchAccessToken(): Promise<string> {
  const region = env.AMAZON_CREATORS_TOKEN_REGION
  const cacheKey = `${region}:${env.AMAZON_CREATORS_CLIENT_ID}`
  if (cachedToken?.key === cacheKey && cachedToken.expiresAt > Date.now() + 60_000) {
    return cachedToken.value
  }
  if (tokenRequest) return tokenRequest

  tokenRequest = (async () => {
    let response: Response
    try {
      response = await fetch(tokenEndpoints[region], {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          grant_type: 'client_credentials',
          client_id: env.AMAZON_CREATORS_CLIENT_ID,
          client_secret: env.AMAZON_CREATORS_CLIENT_SECRET,
          scope: 'creatorsapi::default',
        }),
        signal: AbortSignal.timeout(10_000),
      })
    } catch {
      throw providerError()
    }
    if (!response.ok) throw providerError()
    const parsed = tokenResponseSchema.safeParse(await response.json().catch(() => null))
    if (!parsed.success) throw providerError()

    cachedToken = {
      key: cacheKey,
      value: parsed.data.access_token,
      expiresAt: Date.now() + parsed.data.expires_in * 1000,
    }
    return parsed.data.access_token
  })()

  try {
    return await tokenRequest
  } finally {
    tokenRequest = null
  }
}

export async function searchAmazonProducts(
  search: AmazonProductSearch,
): Promise<{ products: AmazonCatalogProduct[] }> {
  if (!amazonCreatorsConfigured) {
    throw new AppError(
      503,
      'Amazon Creators API is not configured. Add eligible Amazon India Creators API credentials to the backend environment to see live products.',
    )
  }

  const accessToken = await fetchAccessToken()
  const body = {
    keywords: search.keywords,
    searchIndex: search.searchIndex,
    marketplace: 'www.amazon.in',
    currencyOfPreference: 'INR',
    partnerTag: env.AMAZON_CREATORS_PARTNER_TAG,
    itemCount: 10,
    availability: 'Available',
    condition: 'New',
    resources,
    ...(search.brand ? { brand: search.brand } : {}),
    ...(search.minPrice !== undefined
      ? { minPrice: Math.max(1, Math.round(search.minPrice * 100)) }
      : {}),
    ...(search.maxPrice !== undefined
      ? { maxPrice: Math.max(1, Math.round(search.maxPrice * 100)) }
      : {}),
  }

  let response: Response
  try {
    response = await fetch(catalogEndpoint, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${accessToken}`,
        'content-type': 'application/json',
        'x-marketplace': 'www.amazon.in',
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15_000),
    })
  } catch {
    throw providerError()
  }
  if (!response.ok) throw providerError()

  const parsed = searchResponseSchema.safeParse(await response.json().catch(() => null))
  if (!parsed.success) throw providerError()

  const products = parsed.data.itemsResult.items
    .map((item) => toCatalogProduct(item, search))
    .filter((product): product is AmazonCatalogProduct => product !== null)
    .slice(0, 5)
  return { products }
}
