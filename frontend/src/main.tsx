import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import './index.css'
import App from './App.tsx'
import { AuthInitializer } from './components/AuthInitializer.tsx'
import { GuestRoute, ProtectedRoute } from './components/ProtectedRoute.tsx'
import { AppLayout } from './layouts/AppLayout.tsx'
import { ForgotPasswordPage } from './pages/ForgotPasswordPage.tsx'
import { LoginPage } from './pages/LoginPage.tsx'
import { OutfitBuilderPage } from './pages/OutfitBuilderPage.tsx'
import { OutfitsPage } from './pages/OutfitsPage.tsx'
import { ProfilePage } from './pages/ProfilePage.tsx'
import { RegisterPage } from './pages/RegisterPage.tsx'
import { ResetPasswordPage } from './pages/ResetPasswordPage.tsx'
import { ShoppingPage } from './pages/ShoppingPage.tsx'
import { WardrobePage } from './pages/WardrobePage.tsx'

export const AnalyticsPage = lazy(() =>
  import('./pages/AnalyticsPage.tsx').then((module) => ({
    default: module.AnalyticsPage,
  })),
)

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 30_000,
      gcTime: 5 * 60_000,
      refetchOnWindowFocus: false,
    },
  },
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <AuthInitializer>
          <Routes>
            <Route element={<AppLayout />} path="/">
              <Route element={<App />} index />
            </Route>
            <Route
              element={
                <GuestRoute>
                  <LoginPage />
                </GuestRoute>
              }
              path="/login"
            />
            <Route
              element={
                <GuestRoute>
                  <RegisterPage />
                </GuestRoute>
              }
              path="/register"
            />
            <Route element={<ForgotPasswordPage />} path="/forgot-password" />
            <Route element={<ResetPasswordPage />} path="/reset-password" />
            <Route element={<ProtectedRoute />}>
              <Route element={<AppLayout />} path="/profile">
                <Route element={<ProfilePage />} index />
              </Route>
              <Route element={<AppLayout />} path="/wardrobe">
                <Route element={<WardrobePage />} index />
              </Route>
              <Route element={<AppLayout />} path="/outfits">
                <Route element={<OutfitsPage />} index />
                <Route element={<OutfitBuilderPage />} path="builder" />
              </Route>
              <Route element={<AppLayout />} path="/shopping">
                <Route element={<ShoppingPage />} index />
              </Route>
              <Route element={<AppLayout />} path="/analytics">
                <Route
                  element={
                    <Suspense
                      fallback={
                        <main className="analytics-page">
                          <p className="analytics-loading" role="status">
                            Loading wardrobe insights…
                          </p>
                        </main>
                      }
                    >
                      <AnalyticsPage />
                    </Suspense>
                  }
                  index
                />
              </Route>
            </Route>
            <Route
              element={
                <main className="not-found">
                  <h1>Page not found</h1>
                  <a href="/">Return to WardrobeX</a>
                </main>
              }
              path="*"
            />
          </Routes>
        </AuthInitializer>
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
)
