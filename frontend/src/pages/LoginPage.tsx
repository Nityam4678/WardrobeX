import { useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { AuthPanel } from '../components/AuthPanel'
import { login } from '../services/auth'
import { useAuthStore } from '../store/authStore'
import { getApiErrorMessage } from '../utils/apiError'

export function LoginPage() {
  const setSession = useAuthStore((state) => state.setSession)
  const isReady = useAuthStore((state) => state.isReady)
  const [searchParams] = useSearchParams()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setIsSubmitting(true)
    try {
      const session = await login({ email, password })
      setSession(session.user, session.accessToken)
    } catch (submitError) {
      setError(getApiErrorMessage(submitError, 'Unable to sign in. Please try again.'))
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <AuthPanel
      description="Sign in to pick up where your personal edit left off."
      eyebrow="Welcome back"
      footer={
        <>
          New to WardrobeX? <Link to="/register">Create an account</Link>
        </>
      }
      title="Come on in."
    >
      <form className="auth-form" onSubmit={handleSubmit}>
        {searchParams.get('passwordReset') === '1' && (
          <p className="auth-message is-success">Password updated. Please sign in.</p>
        )}
        {error && (
          <p className="auth-message" role="alert">
            {error}
          </p>
        )}
        <div className="auth-field">
          <label htmlFor="login-email">Email address</label>
          <input
            autoComplete="email"
            autoFocus
            id="login-email"
            onChange={(event) => setEmail(event.target.value)}
            placeholder="you@example.com"
            required
            type="email"
            value={email}
          />
        </div>
        <div className="auth-field">
          <label htmlFor="login-password">Password</label>
          <input
            autoComplete="current-password"
            id="login-password"
            maxLength={72}
            onChange={(event) => setPassword(event.target.value)}
            required
            type="password"
            value={password}
          />
        </div>
        <Link className="auth-form-link" to="/forgot-password">
          Forgot your password?
        </Link>
        <button className="auth-submit" disabled={isSubmitting || !isReady} type="submit">
          {!isReady
            ? 'Checking your session…'
            : isSubmitting
              ? 'Signing you in…'
              : 'Sign in'}
        </button>
      </form>
    </AuthPanel>
  )
}
