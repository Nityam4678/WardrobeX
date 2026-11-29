import { useQuery } from '@tanstack/react-query'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { Activity, Archive, Heart, Shirt, Sparkles, TrendingUp } from 'lucide-react'
import { Link } from 'react-router-dom'
import { getAnalyticsDashboard, type AnalyticsItem } from '../services/analytics'
import { getApiErrorMessage } from '../utils/apiError'
import './AnalyticsPage.css'

const chartColors = ['#9a8066', '#6f8579', '#c4a99a', '#8e9b9e', '#d2bd84', '#858379']

function formatDate(value: string | null): string {
  if (!value) return 'Not worn yet'
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date(value))
}

function ItemRank({ item, rank }: { item: AnalyticsItem; rank: number }) {
  return (
    <article className="analytics-item-rank">
      <span className="analytics-rank-number">{String(rank).padStart(2, '0')}</span>
      <img alt="" loading="lazy" src={item.imageUrl} />
      <div className="analytics-item-copy">
        <strong>{item.name}</strong>
        <span>
          {item.category} · {item.primaryColor}
        </span>
      </div>
      <span className="analytics-wear-count">
        {item.wearCount} {item.wearCount === 1 ? 'wear' : 'wears'}
      </span>
    </article>
  )
}

export function AnalyticsPage() {
  const dashboardQuery = useQuery({
    queryKey: ['analytics-dashboard'],
    queryFn: getAnalyticsDashboard,
  })

  if (dashboardQuery.isLoading) {
    return (
      <main className="analytics-page">
        <p className="analytics-loading" role="status">
          Gathering the story of your wardrobe…
        </p>
      </main>
    )
  }

  if (dashboardQuery.isError) {
    return (
      <main className="analytics-page">
        <p className="analytics-error" role="alert">
          {getApiErrorMessage(dashboardQuery.error, 'Unable to load wardrobe analytics.')}
        </p>
      </main>
    )
  }

  if (!dashboardQuery.data) {
    return (
      <main className="analytics-page">
        <p className="analytics-loading" role="status">
          Analytics are not available yet. Please refresh to try again.
        </p>
      </main>
    )
  }

  const { overview, wardrobe, usage } = dashboardQuery.data
  const hasWardrobe = overview.totalWardrobeItems > 0

  return (
    <main className="analytics-page">
      <header className="analytics-heading">
        <p className="analytics-eyebrow">
          <Sparkles aria-hidden="true" size={14} /> A MORE CONSIDERED CLOSET
        </p>
        <h1>
          Your wardrobe,
          <br />
          <em>in perspective.</em>
        </h1>
        <p>
          A thoughtful look at what you own, what you wear, and the pieces ready for
          another outing.
        </p>
      </header>

      <section aria-label="Wardrobe overview" className="analytics-metrics">
        <article className="analytics-metric">
          <span className="analytics-metric-icon">
            <Shirt size={17} />
          </span>
          <span className="analytics-metric-label">WARDROBE PIECES</span>
          <strong>{overview.totalWardrobeItems}</strong>
          <small>in your closet</small>
        </article>
        <article className="analytics-metric">
          <span className="analytics-metric-icon">
            <Archive size={17} />
          </span>
          <span className="analytics-metric-label">SAVED OUTFITS</span>
          <strong>{overview.totalSavedOutfits}</strong>
          <small>{overview.totalFavoriteOutfits} favorited looks</small>
        </article>
        <article className="analytics-metric">
          <span className="analytics-metric-icon">
            <Activity size={17} />
          </span>
          <span className="analytics-metric-label">OUTFIT HISTORY</span>
          <strong>{overview.totalWearEvents}</strong>
          <small>recorded wears</small>
        </article>
        <article className="analytics-metric analytics-metric-utilization">
          <span className="analytics-metric-icon">
            <TrendingUp size={17} />
          </span>
          <span className="analytics-metric-label">WARDROBE UTILIZATION</span>
          <strong>{overview.wardrobeUtilizationPercent}%</strong>
          <div
            aria-label={`Wardrobe utilization ${overview.wardrobeUtilizationPercent}%`}
            className="analytics-utilization-track"
            role="meter"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={overview.wardrobeUtilizationPercent}
          >
            <span style={{ width: `${overview.wardrobeUtilizationPercent}%` }} />
          </div>
        </article>
      </section>

      {!hasWardrobe ? (
        <section className="analytics-empty">
          <Shirt aria-hidden="true" size={25} />
          <h2>Your story starts with a few pieces.</h2>
          <p>Add clothing to your wardrobe to see category, color, and wear insights.</p>
          <Link to="/wardrobe">Open my wardrobe</Link>
        </section>
      ) : (
        <>
          <section aria-label="Wardrobe breakdown" className="analytics-chart-grid">
            <article className="analytics-panel">
              <div className="analytics-panel-heading">
                <div>
                  <p className="analytics-eyebrow">THE COLLECTION</p>
                  <h2>Pieces by category</h2>
                </div>
                <span>{wardrobe.totalItems} total</span>
              </div>
              {wardrobe.categoryDistribution.length ? (
                <div className="analytics-category-chart">
                  <ResponsiveContainer height="100%" width="100%">
                    <PieChart>
                      <Pie
                        data={wardrobe.categoryDistribution}
                        dataKey="count"
                        innerRadius="58%"
                        nameKey="category"
                        outerRadius="84%"
                        paddingAngle={3}
                      >
                        {wardrobe.categoryDistribution.map((entry, index) => (
                          <Cell
                            fill={chartColors[index % chartColors.length]}
                            key={entry.category}
                          />
                        ))}
                      </Pie>
                      <Tooltip
                        formatter={(value) => [`${value} pieces`, 'Items']}
                        contentStyle={{ border: '1px solid #e5e2da', borderRadius: 2 }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                  <ul className="analytics-legend">
                    {wardrobe.categoryDistribution.map((entry, index) => (
                      <li key={entry.category}>
                        <span
                          style={{
                            backgroundColor: chartColors[index % chartColors.length],
                          }}
                        />
                        <span>{entry.category}</span>
                        <strong>{entry.count}</strong>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                <p className="analytics-chart-empty">
                  Category insights will appear here.
                </p>
              )}
            </article>

            <article className="analytics-panel">
              <div className="analytics-panel-heading">
                <div>
                  <p className="analytics-eyebrow">YOUR COLOR STORY</p>
                  <h2>Colors you own</h2>
                </div>
                <span>primary & accents</span>
              </div>
              {wardrobe.colorDistribution.length ? (
                <div className="analytics-color-chart">
                  <ResponsiveContainer height="100%" width="100%">
                    <BarChart
                      data={wardrobe.colorDistribution.slice(0, 8)}
                      margin={{ top: 8, right: 4, bottom: 8, left: -18 }}
                    >
                      <CartesianGrid
                        stroke="#e9e6de"
                        strokeDasharray="3 5"
                        vertical={false}
                      />
                      <XAxis
                        axisLine={false}
                        dataKey="color"
                        tick={{ fill: '#858379', fontSize: 9 }}
                        tickLine={false}
                      />
                      <YAxis
                        allowDecimals={false}
                        axisLine={false}
                        tick={{ fill: '#858379', fontSize: 9 }}
                        tickLine={false}
                      />
                      <Tooltip
                        formatter={(value) => [`${value} pieces`, 'Items']}
                        contentStyle={{ border: '1px solid #e5e2da', borderRadius: 2 }}
                      />
                      <Bar
                        dataKey="count"
                        fill="#9a8066"
                        maxBarSize={38}
                        radius={[3, 3, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <p className="analytics-chart-empty">
                  Add color details to your clothing to see a palette.
                </p>
              )}
            </article>
          </section>

          <section aria-label="Clothing usage" className="analytics-ranking-grid">
            <article className="analytics-panel">
              <div className="analytics-panel-heading">
                <div>
                  <p className="analytics-eyebrow">REACHED FOR, AGAIN</p>
                  <h2>Most worn</h2>
                </div>
              </div>
              {usage.mostUsedItems.length ? (
                <div className="analytics-item-list">
                  {usage.mostUsedItems.map((item, index) => (
                    <ItemRank item={item} key={item.id} rank={index + 1} />
                  ))}
                </div>
              ) : (
                <p className="analytics-chart-empty">
                  Record your first outfit to start your wear story.
                </p>
              )}
            </article>
            <article className="analytics-panel">
              <div className="analytics-panel-heading">
                <div>
                  <p className="analytics-eyebrow">READY FOR ANOTHER DAY OUT</p>
                  <h2>Forgotten pieces</h2>
                </div>
                <span>90+ days or unworn</span>
              </div>
              {usage.forgottenItems.length ? (
                <div className="analytics-item-list">
                  {usage.forgottenItems.map((item, index) => (
                    <ItemRank item={item} key={item.id} rank={index + 1} />
                  ))}
                </div>
              ) : (
                <p className="analytics-chart-empty">
                  {usage.totalWearEvents
                    ? 'Your wardrobe is getting a thoughtful rotation.'
                    : 'Your less-worn pieces will show up here once you log outfits.'}
                </p>
              )}
            </article>
          </section>

          <section
            aria-labelledby="outfit-history-title"
            className="analytics-panel analytics-history"
          >
            <div className="analytics-panel-heading">
              <div>
                <p className="analytics-eyebrow">THE DAYS YOU GOT DRESSED</p>
                <h2 id="outfit-history-title">Outfit history</h2>
              </div>
              <span>{usage.totalWearEvents} wears</span>
            </div>
            {usage.recentHistory.length ? (
              <ol className="analytics-history-list">
                {usage.recentHistory.map((entry) => (
                  <li key={entry.id}>
                    <span className="analytics-history-date">
                      {formatDate(entry.wornAt)}
                    </span>
                    <span className="analytics-history-name">{entry.name}</span>
                    <span className="analytics-history-occasion">{entry.occasion}</span>
                    <span className="analytics-history-items">
                      {entry.itemCount} {entry.itemCount === 1 ? 'piece' : 'pieces'}
                    </span>
                  </li>
                ))}
              </ol>
            ) : (
              <div className="analytics-history-empty">
                <Heart aria-hidden="true" size={19} />
                <p>Wear an outfit and record it to start your personal history.</p>
                <Link to="/outfits">Find an outfit</Link>
              </div>
            )}
          </section>
        </>
      )}
    </main>
  )
}
