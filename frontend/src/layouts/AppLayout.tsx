import { useState } from 'react'
import {
  ArrowUpRight,
  BarChart3,
  House,
  LogOut,
  Menu,
  PenLine,
  Plus,
  Shirt,
  ShoppingBag,
  Sparkles,
  UserRound,
  X,
} from 'lucide-react'
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { logout } from '../services/auth'
import { useAuthStore } from '../store/authStore'
import { getApiErrorMessage } from '../utils/apiError'
import './AppLayout.css'

const navigation = [
  { label: 'Overview', href: '#top', icon: House },
  { label: 'The approach', href: '#approach', icon: Sparkles },
]

export function AppLayout() {
  const [isNavigationOpen, setIsNavigationOpen] = useState(false)
  const [logoutError, setLogoutError] = useState<string | null>(null)
  const user = useAuthStore((state) => state.user)
  const clearSession = useAuthStore((state) => state.clearSession)
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const location = useLocation()

  function closeNavigation() {
    setIsNavigationOpen(false)
  }

  async function handleLogout() {
    setLogoutError(null)
    try {
      await logout()
      queryClient.clear()
      clearSession()
      navigate('/login', { replace: true })
    } catch (error) {
      setLogoutError(getApiErrorMessage(error, 'Unable to sign out. Please try again.'))
    }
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
          <Link
            aria-current={location.pathname === '/wardrobe' ? 'page' : undefined}
            className={`sidebar-link${location.pathname === '/wardrobe' ? ' is-current' : ''}`}
            onClick={closeNavigation}
            to="/wardrobe"
          >
            <Shirt aria-hidden="true" size={17} strokeWidth={1.7} />
            My wardrobe
          </Link>
          <Link
            aria-current={location.pathname === '/outfits' ? 'page' : undefined}
            className={`sidebar-link${location.pathname === '/outfits' ? ' is-current' : ''}`}
            onClick={closeNavigation}
            to="/outfits"
          >
            <Sparkles aria-hidden="true" size={17} strokeWidth={1.7} />
            Outfit ideas
          </Link>
          <Link
            aria-current={location.pathname === '/outfits/builder' ? 'page' : undefined}
            className={`sidebar-link${location.pathname === '/outfits/builder' ? ' is-current' : ''}`}
            onClick={closeNavigation}
            to="/outfits/builder"
          >
            <PenLine aria-hidden="true" size={17} strokeWidth={1.7} />
            Outfit builder
          </Link>
          <Link
            aria-current={location.pathname === '/shopping' ? 'page' : undefined}
            className={`sidebar-link${location.pathname === '/shopping' ? ' is-current' : ''}`}
            onClick={closeNavigation}
            to="/shopping"
          >
            <ShoppingBag aria-hidden="true" size={17} strokeWidth={1.7} />
            Shop missing pieces
          </Link>
          <Link
            aria-current={location.pathname === '/analytics' ? 'page' : undefined}
            className={`sidebar-link${location.pathname === '/analytics' ? ' is-current' : ''}`}
            onClick={closeNavigation}
            to="/analytics"
          >
            <BarChart3 aria-hidden="true" size={17} strokeWidth={1.7} />
            Wardrobe insights
          </Link>
          {navigation.map(({ label, href, icon: Icon }, index) => (
            <a
              aria-current={location.pathname === '/' && index === 0 ? 'page' : undefined}
              className={`sidebar-link${location.pathname === '/' && index === 0 ? ' is-current' : ''}`}
              href={href}
              key={label}
              onClick={closeNavigation}
            >
              <Icon aria-hidden="true" size={17} strokeWidth={1.7} />
              {label}
            </a>
          ))}
          {user ? (
            <Link className="sidebar-link" onClick={closeNavigation} to="/profile">
              <UserRound aria-hidden="true" size={17} strokeWidth={1.7} />
              Your profile
            </Link>
          ) : (
            <Link className="sidebar-link" onClick={closeNavigation} to="/login">
              <UserRound aria-hidden="true" size={17} strokeWidth={1.7} />
              Sign in
            </Link>
          )}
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
        <div className="sidebar-session">
          {logoutError && (
            <p className="sidebar-error" role="alert">
              {logoutError}
            </p>
          )}
          {user ? (
            <>
              <span className="sidebar-user-name">{user.name}</span>
              <button className="sidebar-logout" onClick={handleLogout} type="button">
                <LogOut aria-hidden="true" size={14} />
                Sign out
              </button>
            </>
          ) : (
            <Link className="sidebar-signup" onClick={closeNavigation} to="/register">
              Create your account <ArrowUpRight aria-hidden="true" size={13} />
            </Link>
          )}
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
          {user ? (
            <div className="navbar-actions">
              <Link className="navbar-wardrobe-link" to="/wardrobe">
                <Plus aria-hidden="true" size={14} /> Add a piece
              </Link>
              <Link className="navbar-link" to="/profile">
                {user.name} <ArrowUpRight aria-hidden="true" size={14} />
              </Link>
            </div>
          ) : (
            <Link className="navbar-link" to="/register">
              Create an account <ArrowUpRight aria-hidden="true" size={14} />
            </Link>
          )}
        </header>
        <Outlet />
      </div>
    </div>
  )
}
