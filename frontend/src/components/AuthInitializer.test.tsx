// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  refreshSession: vi.fn(),
}))

vi.mock('../services/auth.js', () => ({
  refreshSession: mocks.refreshSession,
}))

import type { AuthSession } from '../services/api.js'
import { AuthInitializer } from './AuthInitializer.js'
import { useAuthStore } from '../store/authStore.js'

describe('auth session cache isolation', () => {
  beforeEach(() => {
    useAuthStore.getState().clearSession()
    mocks.refreshSession.mockReset()
  })

  it('clears private query data when a refreshed session belongs to another account', async () => {
    const client = new QueryClient()
    const previousUser = {
      id: 'account-a',
      name: 'Account A',
      email: 'account-a@example.test',
      createdAt: '2026-01-01T00:00:00.000Z',
    }
    const nextSession: AuthSession = {
      accessToken: 'replacement-access-token',
      user: {
        id: 'account-b',
        name: 'Account B',
        email: 'account-b@example.test',
        createdAt: '2026-01-01T00:00:00.000Z',
      },
    }
    useAuthStore.getState().setSession(previousUser, 'previous-access-token')
    client.setQueryData(['wardrobe'], [{ id: 'account-a-item' }])
    mocks.refreshSession.mockResolvedValue(nextSession)

    render(
      <QueryClientProvider client={client}>
        <AuthInitializer>
          <div>Ready</div>
        </AuthInitializer>
      </QueryClientProvider>,
    )

    await waitFor(() => {
      expect(useAuthStore.getState().user?.id).toBe('account-b')
    })
    expect(client.getQueryData(['wardrobe'])).toBeUndefined()
    client.clear()
    useAuthStore.getState().clearSession()
  })
})
