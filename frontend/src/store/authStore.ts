import { create } from 'zustand'
import { setApiAccessToken } from '../services/api'
import type { AuthUser } from '../services/api'

interface AuthState {
  user: AuthUser | null
  isReady: boolean
  error: string | null
  retryCount: number
  setSession: (user: AuthUser | null, accessToken: string | null) => void
  setUser: (user: AuthUser) => void
  setReady: (isReady: boolean) => void
  setError: (message: string | null) => void
  retry: () => void
  clearSession: () => void
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  isReady: false,
  error: null,
  retryCount: 0,
  setSession: (user, accessToken) => {
    setApiAccessToken(accessToken)
    set({ user, error: null, isReady: true })
  },
  setUser: (user) => set({ user }),
  setReady: (isReady) => set({ isReady }),
  setError: (error) => set({ error }),
  retry: () => set((state) => ({ retryCount: state.retryCount + 1 })),
  clearSession: () => {
    setApiAccessToken(null)
    set({ user: null, error: null })
  },
}))
