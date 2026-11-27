import type { ReactNode } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuthStore } from '../store/authStore'

export function ProtectedRoute() {
  const isReady = useAuthStore((state) => state.isReady)
  const error = useAuthStore((state) => state.error)
  const retry = useAuthStore((state) => state.retry)
  const user = useAuthStore((state) => state.user)
  const location = useLocation()

  if (!isReady) {
    return <p className="auth-loading">Checking your WardrobeX session…</p>
  }

  if (error) {
    return (
      <p className="auth-loading" role="alert">
        {error}
        <button className="auth-retry" onClick={retry} type="button">
          Try again
        </button>
      </p>
    )
  }

  if (!user) {
    return <Navigate replace state={{ from: location.pathname }} to="/login" />
  }

  return <Outlet />
}

export function GuestRoute({ children }: { children: ReactNode }) {
  const isReady = useAuthStore((state) => state.isReady)
  const error = useAuthStore((state) => state.error)
  const retry = useAuthStore((state) => state.retry)
  const user = useAuthStore((state) => state.user)

  if (isReady && user) return <Navigate replace to="/profile" />
  if (error) {
    return (
      <p className="auth-loading" role="alert">
        {error}
        <button className="auth-retry" onClick={retry} type="button">
          Try again
        </button>
      </p>
    )
  }
  return children
}
