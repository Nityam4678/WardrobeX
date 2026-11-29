import axios from 'axios'
import { useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import type { ReactNode } from 'react'
import { useAuthStore } from '../store/authStore'
import { refreshSession } from '../services/auth'
import { getApiErrorMessage } from '../utils/apiError'

export function AuthInitializer({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const retryCount = useAuthStore((state) => state.retryCount)
  const setSession = useAuthStore((state) => state.setSession)
  const setReady = useAuthStore((state) => state.setReady)
  const setError = useAuthStore((state) => state.setError)
  const clearSession = useAuthStore((state) => state.clearSession)

  useEffect(() => {
    let active = true

    void refreshSession()
      .then((session) => {
        if (active) {
          if (session) {
            const currentUserId = useAuthStore.getState().user?.id
            if (currentUserId && currentUserId !== session.user.id) {
              queryClient.clear()
            }
            setSession(session.user, session.accessToken)
          } else {
            queryClient.clear()
            clearSession()
          }
        }
      })
      .catch((error: unknown) => {
        if (!active) return
        if (axios.isAxiosError(error) && error.response?.status === 401) {
          if (!useAuthStore.getState().user) clearSession()
        } else {
          setError(getApiErrorMessage(error, 'Unable to verify your session.'))
        }
      })
      .finally(() => {
        if (active) setReady(true)
      })

    return () => {
      active = false
    }
  }, [retryCount, setError, setReady, setSession, clearSession, queryClient])

  useEffect(() => {
    function clearExpiredSession() {
      queryClient.clear()
      clearSession()
      setReady(true)
    }
    window.addEventListener('wardrobex:session-expired', clearExpiredSession)
    return () =>
      window.removeEventListener('wardrobex:session-expired', clearExpiredSession)
  }, [clearSession, setReady, queryClient])

  return children
}
