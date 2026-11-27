import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import './AuthPanel.css'

interface AuthPanelProps {
  eyebrow: string
  title: string
  description: string
  children: ReactNode
  footer: ReactNode
}

export function AuthPanel({
  eyebrow,
  title,
  description,
  children,
  footer,
}: AuthPanelProps) {
  return (
    <main className="auth-page">
      <header className="auth-header">
        <Link aria-label="WardrobeX home" className="auth-brand" to="/">
          <span className="auth-brand-mark">W</span>
          wardrobe<span>x</span>
        </Link>
        <Link className="auth-home-link" to="/">
          Back to the edit
        </Link>
      </header>
      <section aria-labelledby="auth-title" className="auth-content">
        <div className="auth-card">
          <p className="auth-eyebrow">{eyebrow}</p>
          <h1 id="auth-title">{title}</h1>
          <p className="auth-description">{description}</p>
          {children}
          <div className="auth-footer">{footer}</div>
        </div>
        <p className="auth-tagline">YOUR CLOSET, RECONSIDERED.</p>
      </section>
    </main>
  )
}
