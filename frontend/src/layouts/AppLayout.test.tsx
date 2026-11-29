// Runtime validation coverage for: responsive workspace navigation
// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { AppLayout } from './AppLayout.js'

describe('AppLayout navigation', () => {
  it('opens and closes the mobile sidebar', () => {
    const router = createMemoryRouter(
      [
        {
          path: '/',
          element: <AppLayout />,
          children: [{ index: true, element: <h1>Overview page</h1> }],
        },
      ],
      { initialEntries: ['/'] },
    )
    const queryClient = new QueryClient()

    render(
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    )

    const sidebar = screen.getByLabelText('Sidebar')
    const openButton = screen.getByRole('button', { name: 'Open menu' })

    expect(screen.getByRole('heading', { name: 'Overview page' })).toBeTruthy()
    expect(openButton.getAttribute('aria-expanded')).toBe('false')

    fireEvent.click(openButton)
    expect(sidebar.classList.contains('is-open')).toBe(true)
    expect(
      screen.getByRole('button', { name: 'Close menu' }).getAttribute('aria-expanded'),
    ).toBe('true')

    fireEvent.click(screen.getByRole('button', { name: 'Close navigation' }))
    expect(sidebar.classList.contains('is-open')).toBe(false)
    queryClient.clear()
  })
})
