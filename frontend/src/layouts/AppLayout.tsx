import { useState } from 'react'
import {
  ArrowUpRight,
  House,
  LogOut,
  Menu,
  Shirt,
  Sparkles,
  UserRound,
  X,
} from 'lucide-react'
import { Link, Outlet, useNavigate } from 'react-router-dom'
import { logout } from '../services/auth'
import { useAuthStore } from '../store/authStore'
import { getApiErrorMessage } from '../utils/apiError'
import './AppLayout.css'

const navigation = [
  { label: 'Overview', href: '#top', icon: House },
  { label: 'Your edit', href: '#preview', icon: Shirt },
  { label: 'The approach', href: '#approach', icon: Sparkles },
]

export function AppLayout() {
  const [isNavigationOpen, setIsNavigationOpen] = useState(false)
  const [logoutError, setLogoutError] = useState<string | null>(null)
  const user = useAuthStore((state) => state.user)
  const clearSession = useAuthStore((state) => state.clearSession)
  const navigate = useNavigate()

  function closeNavigation() {
    setIsNavigationOpen(false)
  }

  async function handleLogout() {
    setLogoutError(null)
    try {
      await logout()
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
            <Link className="navbar-link" to="/profile">
              {user.name} <ArrowUpRight aria-hidden="true" size={14} />
            </Link>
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
