import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { AuthPanel } from '../components/AuthPanel'
import { register } from '../services/auth'
import { useAuthStore } from '../store/authStore'
import { getApiErrorMessage } from '../utils/apiError'

export function RegisterPage() {
  const setSession = useAuthStore((state) => state.setSession)
  const isReady = useAuthStore((state) => state.isReady)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setIsSubmitting(true)
    try {
      const session = await register({ name, email, password })
      setSession(session.user, session.accessToken)
    } catch (submitError) {
      setError(getApiErrorMessage(submitError, 'Unable to create your account.'))
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <AuthPanel
      description="A few details, and your closet gets a fresh perspective."
      eyebrow="Make yourself at home"
      footer={
        <>
          Already have an account? <Link to="/login">Sign in</Link>
        </>
      }
      title="Your next chapter."
    >
      <form className="auth-form" onSubmit={handleSubmit}>
        {error && (
          <p className="auth-message" role="alert">
            {error}
          </p>
        )}
        <div className="auth-field">
          <label htmlFor="register-name">Your name</label>
          <input
            autoComplete="name"
            autoFocus
            id="register-name"
            maxLength={80}
            onChange={(event) => setName(event.target.value)}
            placeholder="How should we call you?"
            required
            type="text"
            value={name}
          />
        </div>
        <div className="auth-field">
          <label htmlFor="register-email">Email address</label>
          <input
            autoComplete="email"
            id="register-email"
            onChange={(event) => setEmail(event.target.value)}
            placeholder="you@example.com"
            required
            type="email"
            value={email}
          />
        </div>
        <div className="auth-field">
          <label htmlFor="register-password">Password</label>
          <input
            autoComplete="new-password"
            id="register-password"
            minLength={12}
            maxLength={72}
            onChange={(event) => setPassword(event.target.value)}
            required
            type="password"
            value={password}
          />
          <span className="auth-hint">Use at least 12 characters.</span>
        </div>
        <button className="auth-submit" disabled={isSubmitting || !isReady} type="submit">
          {!isReady
            ? 'Checking your session…'
            : isSubmitting
              ? 'Creating your account…'
              : 'Create account'}
        </button>
      </form>
    </AuthPanel>
  )
}
