// Runtime validation coverage for: authenticated route access
// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { afterEach, describe, expect, it } from 'vitest'
import { ProtectedRoute } from './ProtectedRoute'
import { useAuthStore } from '../store/authStore'

afterEach(() => {
  cleanup()
  useAuthStore.getState().clearSession()
  useAuthStore.getState().setReady(true)
})

function renderProtectedRoute() {
  const router = createMemoryRouter(
    [
      {
        path: '/login',
        element: <p>Sign in page</p>,
      },
      {
        element: <ProtectedRoute />,
        children: [{ path: '/profile', element: <p>Private profile</p> }],
      },
    ],
    { initialEntries: ['/profile'] },
  )

  return render(<RouterProvider router={router} />)
}

describe('protected routes', () => {
  it('redirects guests to sign in', async () => {
    useAuthStore.getState().setSession(null, null)
    renderProtectedRoute()

    expect(await screen.findByText('Sign in page')).toBeTruthy()
    expect(screen.queryByText('Private profile')).toBeNull()
  })

  it('renders the private page for a signed-in user', () => {
    useAuthStore.getState().setSession(
      {
        id: 'user-1',
        name: 'Wardrobe Tester',
        email: 'tester@example.test',
        createdAt: new Date().toISOString(),
      },
      'test-access-token',
    )
    renderProtectedRoute()

    expect(screen.getByText('Private profile')).toBeTruthy()
    expect(screen.queryByText('Sign in page')).toBeNull()
  })
})
