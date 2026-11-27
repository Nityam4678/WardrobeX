import { useState } from 'react'
import { ArrowUpRight, House, Menu, Shirt, Sparkles, X } from 'lucide-react'
import { Outlet } from 'react-router-dom'
import './AppLayout.css'

const navigation = [
  { label: 'Overview', href: '#top', icon: House },
  { label: 'Your edit', href: '#preview', icon: Shirt },
  { label: 'The approach', href: '#approach', icon: Sparkles },
]

export function AppLayout() {
  const [isNavigationOpen, setIsNavigationOpen] = useState(false)

  function closeNavigation() {
    setIsNavigationOpen(false)
  }

  return (
    <div className="workspace">
      {isNavigationOpen && (
        <button
          aria-label="Close navigation"
          className="navigation-scrim"
          onClick={closeNavigation}
          type="button"
        />
      )}
      <aside
        aria-label="Sidebar"
        className={`workspace-sidebar${isNavigationOpen ? ' is-open' : ''}`}
      >
        <a
          aria-label="WardrobeX home"
          className="sidebar-brand"
          href="#top"
          onClick={closeNavigation}
        >
          <span className="sidebar-brand-mark">W</span>
          <span>
            wardrobe<span className="brand-muted">x</span>
            <small>YOUR PERSONAL EDIT</small>
          </span>
        </a>
        <p className="sidebar-caption">YOUR SPACE</p>
        <nav aria-label="Workspace navigation" className="sidebar-nav">
          {navigation.map(({ label, href, icon: Icon }, index) => (
            <a
              aria-current={index === 0 ? 'page' : undefined}
              className={`sidebar-link${index === 0 ? ' is-current' : ''}`}
              href={href}
              key={label}
              onClick={closeNavigation}
            >
              <Icon aria-hidden="true" size={17} strokeWidth={1.7} />
              {label}
            </a>
          ))}
        </nav>
        <div className="sidebar-note">
          <span className="sidebar-note-mark" aria-hidden="true">
            W
          </span>
          <p>Good style starts with what you already own.</p>
          <a href="#approach" onClick={closeNavigation}>
            Our point of view <ArrowUpRight aria-hidden="true" size={13} />
          </a>
        </div>
        <div className="sidebar-footer">A MORE CONSIDERED CLOSET.</div>
      </aside>

      <div className="workspace-main">
        <header className="workspace-navbar">
          <button
            aria-expanded={isNavigationOpen}
            aria-label={isNavigationOpen ? 'Close menu' : 'Open menu'}
            className="mobile-menu-button"
            onClick={() => setIsNavigationOpen((isOpen) => !isOpen)}
            type="button"
          >
            {isNavigationOpen ? <X size={19} /> : <Menu size={19} />}
          </button>
          <span className="navbar-context">A little more you, every day</span>
          <a className="navbar-link" href="#preview">
            Explore your edit <ArrowUpRight aria-hidden="true" size={14} />
          </a>
        </header>
        <Outlet />
      </div>
    </div>
  )
}
