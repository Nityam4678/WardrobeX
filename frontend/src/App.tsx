import { ArrowDown, ArrowRight, ArrowUpRight, Sparkles } from 'lucide-react'
import './App.css'

const wardrobePieces = [
  { label: 'The everyday knit', tone: 'knit', category: 'KNITWEAR' },
  { label: 'The perfect layer', tone: 'coat', category: 'OUTERWEAR' },
  { label: 'Your go-to denim', tone: 'denim', category: 'DENIM' },
]

function App() {
  return (
    <main className="min-h-screen app-shell" id="top">
      <section aria-labelledby="hero-title" className="hero-section">
        <div className="hero-copy">
          <p className="eyebrow">
            <Sparkles aria-hidden="true" size={14} />A little more you, every day
          </p>
          <h1 id="hero-title">
            Get dressed like
            <br />
            you <em>mean it.</em>
          </h1>
          <p className="hero-description">
            The best outfit you own might be one you haven’t thought of yet. Make space
            for new ideas in the closet you already love.
          </p>
          <a className="primary-link" href="#approach">
            Find your fresh perspective <ArrowRight size={16} />
          </a>
          <div className="hero-note">
            <span className="note-line" />
            YOUR CLOSET, WITH A POINT OF VIEW
          </div>
        </div>

        <div
          aria-label="A preview of a thoughtfully curated wardrobe"
          className="wardrobe-scene"
          id="preview"
          role="img"
        >
          <div className="scene-backdrop" />
          <div className="scene-caption">
            <span>01 — YOUR EVERYDAY EDIT</span>
            <ArrowUpRight aria-hidden="true" size={16} />
          </div>
          <div className="garment-stack">
            {wardrobePieces.map((piece, index) => (
              <article
                className={`garment-card garment-card-${index + 1}`}
                key={piece.label}
              >
                <div aria-hidden="true" className={`garment-visual ${piece.tone}`}>
                  <span className="garment-shape" />
                </div>
                <div className="garment-info">
                  <span>{piece.category}</span>
                  <p>{piece.label}</p>
                </div>
              </article>
            ))}
          </div>
          <div className="scene-index">
            <span>01</span>
            <span className="index-rule" />
            <span>03</span>
          </div>
          <span aria-hidden="true" className="scene-stamp">
            W
          </span>
        </div>
      </section>

      <section
        aria-labelledby="approach-title"
        className="approach-section"
        id="approach"
      >
        <div className="approach-heading">
          <p className="eyebrow">A considered closet is a calmer one</p>
          <h2 id="approach-title">
            More ways to wear
            <br />
            <em>what you have.</em>
          </h2>
        </div>
        <div className="approach-detail">
          <p>
            WardrobeX brings your pieces together, spots the combinations you might have
            missed, and makes getting dressed feel like you again.
          </p>
          <a href="#top">
            Back to the beginning <ArrowDown aria-hidden="true" size={15} />
          </a>
        </div>
      </section>

      <footer className="site-footer">
        <span>WARDROBEX — YOUR CLOSET, RECONSIDERED.</span>
        <span>MADE FOR THE WAY YOU ACTUALLY GET DRESSED.</span>
      </footer>
    </main>
  )
}

export default App
