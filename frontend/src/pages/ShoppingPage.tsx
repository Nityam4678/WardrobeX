import { useEffect, useMemo, useState, type FormEvent } from 'react'
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import {
  ArrowRight,
  Check,
  CircleAlert,
  ExternalLink,
  Search,
  ShoppingBag,
  Sparkles,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { findMissingItems, getShoppingRecommendations } from '../services/shopping'
import type { ShoppingRecommendation } from '../services/shopping'
import { getWardrobe } from '../services/wardrobe'
import { getApiErrorMessage } from '../utils/apiError'
import './ShoppingPage.css'

function availabilityLabel(value: string): string {
  if (value === 'IN_STOCK') return 'In stock'
  if (value === 'IN_STOCK_SCARCE') return 'Limited availability'
  return 'Available with lead time'
}

export function ShoppingPage() {
  const queryClient = useQueryClient()
  const [selectedItemIds, setSelectedItemIds] = useState<string[]>([])
  const [search, setSearch] = useState('')
  const [brand, setBrand] = useState('')
  const [selectionError, setSelectionError] = useState<string | null>(null)
  const [minPrice, setMinPrice] = useState('')
  const [maxPrice, setMaxPrice] = useState('')
  const [generatedRecommendation, setGeneratedRecommendation] =
    useState<ShoppingRecommendation | null>(null)
  const [currentTime, setCurrentTime] = useState(Number.POSITIVE_INFINITY)

  const wardrobeQuery = useInfiniteQuery({
    queryKey: ['wardrobe', 'shopping-picker'],
    initialPageParam: 1,
    queryFn: ({ pageParam }) =>
      getWardrobe({ page: pageParam, limit: 48, sort: 'recent' }),
    getNextPageParam: (lastPage) =>
      lastPage.pagination.page < lastPage.pagination.pages
        ? lastPage.pagination.page + 1
        : undefined,
  })
  const historyQuery = useQuery({
    queryKey: ['shopping-recommendations'],
    queryFn: () => getShoppingRecommendations(),
    staleTime: 5 * 60 * 1000,
  })

  const analyzeMutation = useMutation({
    mutationFn: findMissingItems,
    onSuccess: (recommendation) => {
      setGeneratedRecommendation(recommendation)
      void queryClient.invalidateQueries({ queryKey: ['shopping-recommendations'] })
    },
  })

  const wardrobeItems = useMemo(
    () => wardrobeQuery.data?.pages.flatMap((page) => page.items) ?? [],
    [wardrobeQuery.data],
  )
  const visibleItems = useMemo(() => {
    const query = search.trim().toLocaleLowerCase()
    return query
      ? wardrobeItems.filter((item) =>
          `${item.name} ${item.category} ${item.primaryColor}`
            .toLocaleLowerCase()
            .includes(query),
        )
      : wardrobeItems
  }, [search, wardrobeItems])
  const recommendationCandidates = [
    generatedRecommendation,
    ...(historyQuery.data?.recommendations ?? []),
  ].filter((item): item is ShoppingRecommendation => item !== null)
  const recommendation = recommendationCandidates.find(
    (item) => new Date(item.expiresAt).getTime() > currentTime,
  )

  useEffect(() => {
    const initialTimer = window.setTimeout(() => setCurrentTime(Date.now()), 0)
    return () => window.clearTimeout(initialTimer)
  }, [])

  useEffect(() => {
    const expiry = recommendation?.expiresAt
    if (!expiry) return
    const timeout = window.setTimeout(
      () => setCurrentTime(Date.now()),
      Math.min(2_147_483_647, Math.max(1, new Date(expiry).getTime() - Date.now() + 1)),
    )
    return () => window.clearTimeout(timeout)
  }, [recommendation?.id, recommendation?.expiresAt])

  function toggleItem(id: string) {
    if (selectedItemIds.includes(id)) {
      setSelectedItemIds((current) => current.filter((value) => value !== id))
      setSelectionError(null)
      return
    }
    if (selectedItemIds.length >= 20) {
      setSelectionError('Choose up to 20 pieces for one outfit match.')
      return
    }
    setSelectedItemIds((current) => [...current, id])
    setSelectionError(null)
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (selectedItemIds.length === 0) return
    analyzeMutation.mutate({
      itemIds: selectedItemIds,
      ...(brand.trim() ? { brand: brand.trim() } : {}),
      ...(minPrice ? { minPrice: Number(minPrice) } : {}),
      ...(maxPrice ? { maxPrice: Number(maxPrice) } : {}),
    })
  }

  const noWardrobeItems = wardrobeQuery.isSuccess && wardrobeItems.length === 0

  return (
    <main className="shopping-page">
      <header className="shopping-heading">
        <p className="shopping-eyebrow">
          <Sparkles aria-hidden="true" size={14} /> THE THOUGHTFUL ADDITION
        </p>
        <h1>
          Find the missing
          <br />
          <em>piece, not more stuff.</em>
        </h1>
        <p>
          Start with what you already own. We’ll look for a considered finishing piece—and
          show closet alternatives before suggesting a purchase.
        </p>
      </header>

      <form className="shopping-brief" onSubmit={submit}>
        <div className="shopping-brief-heading">
          <div>
            <p className="shopping-eyebrow">01 / YOUR STARTING POINT</p>
            <h2>Build from these pieces</h2>
          </div>
          <span>{selectedItemIds.length} selected</span>
        </div>

        {noWardrobeItems ? (
          <div className="shopping-empty">
            <ShoppingBag aria-hidden="true" size={24} />
            <div>
              <strong>Your closet comes first.</strong>
              <p>Add clothing to your wardrobe before matching missing pieces.</p>
              <Link to="/wardrobe">
                Open my wardrobe <ArrowRight aria-hidden="true" size={14} />
              </Link>
            </div>
          </div>
        ) : (
          <>
            <div className="shopping-picker-tools">
              <label className="shopping-search">
                <span>Search your wardrobe</span>
                <span className="shopping-search-input">
                  <Search aria-hidden="true" size={15} />
                  <input
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Name, category or color"
                    value={search}
                  />
                </span>
              </label>
              <Link to="/wardrobe">Manage wardrobe</Link>
            </div>
            {wardrobeQuery.isLoading ? (
              <div className="shopping-loading" role="status">
                Loading your wardrobe…
              </div>
            ) : wardrobeQuery.isError ? (
              <p className="shopping-error" role="alert">
                {getApiErrorMessage(wardrobeQuery.error, 'Unable to load your wardrobe.')}
              </p>
            ) : (
              <div aria-label="Select outfit pieces" className="shopping-item-grid">
                {visibleItems.map((item) => {
                  const isSelected = selectedItemIds.includes(item.id)
                  return (
                    <button
                      aria-pressed={isSelected}
                      className={`shopping-wardrobe-item${isSelected ? ' is-selected' : ''}`}
                      key={item.id}
                      onClick={() => toggleItem(item.id)}
                      type="button"
                    >
                      <img alt="" loading="lazy" src={item.imageUrl} />
                      <span>
                        <strong>{item.name}</strong>
                        <small>
                          {item.category} · {item.primaryColor}
                        </small>
                      </span>
                      <span aria-hidden="true" className="shopping-select-mark">
                        {isSelected && <Check size={14} />}
                      </span>
                    </button>
                  )
                })}
                {visibleItems.length === 0 && (
                  <p className="shopping-no-items">
                    {wardrobeItems.length === 0
                      ? 'Add a few pieces to your wardrobe to get started.'
                      : 'No pieces match that search.'}
                  </p>
                )}
              </div>
            )}
            {wardrobeQuery.hasNextPage && (
              <button
                className="shopping-load-more"
                disabled={wardrobeQuery.isFetchingNextPage}
                onClick={() => void wardrobeQuery.fetchNextPage()}
                type="button"
              >
                {wardrobeQuery.isFetchingNextPage ? 'Loading…' : 'Load more pieces'}
              </button>
            )}
          </>
        )}

        <div className="shopping-filters">
          <div>
            <p className="shopping-eyebrow">02 / OPTIONAL FILTERS</p>
            <h2>Keep it within reach</h2>
          </div>
          <label>
            Brand
            <input
              maxLength={80}
              onChange={(event) => setBrand(event.target.value)}
              placeholder="Any brand"
              value={brand}
            />
          </label>
          <label>
            Minimum budget <small>INR</small>
            <input
              inputMode="decimal"
              max="500000"
              min="0.01"
              onChange={(event) => setMinPrice(event.target.value)}
              placeholder="No minimum"
              step="0.01"
              type="number"
              value={minPrice}
            />
          </label>
          <label>
            Maximum budget <small>INR</small>
            <input
              inputMode="decimal"
              max="500000"
              min="0.01"
              onChange={(event) => setMaxPrice(event.target.value)}
              placeholder="No maximum"
              step="0.01"
              type="number"
              value={maxPrice}
            />
          </label>
        </div>

        {minPrice && maxPrice && Number(minPrice) > Number(maxPrice) && (
          <p className="shopping-error" role="alert">
            Maximum budget must be at least the minimum budget.
          </p>
        )}
        {selectionError && (
          <p className="shopping-error" role="alert">
            {selectionError}
          </p>
        )}
        {analyzeMutation.isError && (
          <p className="shopping-error" role="alert">
            {getApiErrorMessage(
              analyzeMutation.error,
              'Unable to analyze this outfit. Please try again.',
            )}
          </p>
        )}
        <div className="shopping-submit-row">
          <span>Live listings only · no sample products</span>
          <button
            className="shopping-submit-button"
            disabled={
              selectedItemIds.length === 0 ||
              analyzeMutation.isPending ||
              (Boolean(minPrice && maxPrice) && Number(minPrice) > Number(maxPrice))
            }
            type="submit"
          >
            {analyzeMutation.isPending ? (
              'Finding a match…'
            ) : (
              <>
                Find missing pieces <ArrowRight aria-hidden="true" size={15} />
              </>
            )}
          </button>
        </div>
      </form>

      <section aria-labelledby="shopping-results-title" className="shopping-results">
        <div className="shopping-results-heading">
          <div>
            <p className="shopping-eyebrow">THE MATCH</p>
            <h2 id="shopping-results-title">A little more considered</h2>
          </div>
          {recommendation && (
            <span>
              Results expire in{' '}
              {Math.max(
                0,
                Math.ceil(
                  (new Date(recommendation.expiresAt).getTime() - currentTime) /
                    (60 * 60 * 1000),
                ),
              )}
              h
            </span>
          )}
        </div>

        {historyQuery.isLoading && !generatedRecommendation ? (
          <div className="shopping-loading" role="status">
            Loading recent matches…
          </div>
        ) : historyQuery.isError && !generatedRecommendation ? (
          <p className="shopping-error" role="alert">
            {getApiErrorMessage(
              historyQuery.error,
              'Unable to load recent shopping recommendations.',
            )}
          </p>
        ) : !recommendation ? (
          <div className="shopping-results-empty">
            <ShoppingBag aria-hidden="true" size={24} />
            <h3>No pieces to shop for yet.</h3>
            <p>Select a few items above to see what could complete the look.</p>
          </div>
        ) : (
          <>
            {recommendation.catalogMessage && (
              <div className="shopping-catalog-note" role="status">
                <CircleAlert aria-hidden="true" size={17} />
                <p>{recommendation.catalogMessage}</p>
              </div>
            )}
            {recommendation.catalogStatus === 'ready' && (
              <p className="shopping-affiliate-disclosure">
                As an Amazon Associate I earn from qualifying purchases. Prices and
                availability can change; confirm details on Amazon.
              </p>
            )}
            {recommendation.suggestions.length === 0 ? (
              <div className="shopping-results-empty">
                <Check aria-hidden="true" size={24} />
                <h3>This look is already complete.</h3>
                <p>No obvious wardrobe gaps to fill. Wear what you love.</p>
              </div>
            ) : (
              <div className="shopping-suggestion-list">
                {recommendation.suggestions.map((suggestion) => (
                  <article className="shopping-suggestion" key={suggestion.slot}>
                    <div className="shopping-suggestion-heading">
                      <div>
                        <span className="shopping-suggestion-label">
                          {suggestion.label}
                        </span>
                        <h3>
                          {suggestion.suggestedColor} · {suggestion.suggestedStyle}
                        </h3>
                      </div>
                      <span
                        className={`shopping-suggestion-status is-${suggestion.status}`}
                      >
                        {suggestion.status === 'closet_alternative'
                          ? 'Already in your closet'
                          : suggestion.status === 'shopping'
                            ? 'Live catalog'
                            : suggestion.status === 'catalog_unavailable'
                              ? 'Catalog not connected'
                              : 'No live match'}
                      </span>
                    </div>
                    <p className="shopping-match-reason">{suggestion.whyItMatches}</p>
                    {suggestion.status === 'closet_alternative' ? (
                      <p className="shopping-closet-alternative">
                        You already have {suggestion.closetAlternativeCount}{' '}
                        {suggestion.closetAlternativeCount === 1 ? 'piece' : 'pieces'} in
                        this category. Try those before buying something new.{' '}
                        <Link to="/wardrobe">Browse your closet</Link>
                      </p>
                    ) : suggestion.products.length > 0 ? (
                      <div className="shopping-product-grid">
                        {suggestion.products.map((product) => (
                          <article className="shopping-product" key={product.id}>
                            <a
                              aria-label={`View ${product.name} on Amazon India`}
                              className="shopping-product-image"
                              href={product.productUrl}
                              rel="sponsored noreferrer"
                              target="_blank"
                            >
                              <img
                                alt={product.name}
                                loading="lazy"
                                src={product.imageUrl}
                              />
                              <ExternalLink aria-hidden="true" size={14} />
                            </a>
                            <div className="shopping-product-content">
                              <span className="shopping-product-brand">
                                {product.brand}
                              </span>
                              <h4>{product.name}</h4>
                              <strong>{product.price.displayAmount}</strong>
                              <small>{availabilityLabel(product.availability)}</small>
                              <a
                                className="shopping-product-link"
                                href={product.productUrl}
                                rel="sponsored noreferrer"
                                target="_blank"
                              >
                                View on Amazon India{' '}
                                <ArrowRight aria-hidden="true" size={13} />
                              </a>
                            </div>
                          </article>
                        ))}
                      </div>
                    ) : suggestion.status === 'no_results' ? (
                      <p className="shopping-no-match">
                        No live listing met the selected filters. Try a wider budget or
                        remove the brand filter.
                      </p>
                    ) : null}
                  </article>
                ))}
              </div>
            )}
          </>
        )}
      </section>
    </main>
  )
}
