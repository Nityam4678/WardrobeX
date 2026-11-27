import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { AuthPanel } from '../components/AuthPanel'
import { requestPasswordReset } from '../services/auth'
import { getApiErrorMessage } from '../utils/apiError'

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setMessage(null)
    setIsSubmitting(true)
    try {
      setMessage(await requestPasswordReset(email))
    } catch (submitError) {
      setError(
        getApiErrorMessage(submitError, 'Unable to request a password reset right now.'),
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <AuthPanel
      description="Enter the email address on your account and we’ll send a reset link."
      eyebrow="A fresh start"
      footer={
        <>
          Remembered it? <Link to="/login">Back to sign in</Link>
        </>
      }
      title="Let’s get you back."
    >
      <form className="auth-form" onSubmit={handleSubmit}>
        {error && (
          <p className="auth-message" role="alert">
            {error}
          </p>
        )}
        {message && <p className="auth-message is-success">{message}</p>}
        <div className="auth-field">
          <label htmlFor="forgot-email">Email address</label>
          <input
            autoComplete="email"
            autoFocus
            id="forgot-email"
            onChange={(event) => setEmail(event.target.value)}
            placeholder="you@example.com"
            required
            type="email"
            value={email}
          />
        </div>
        <button className="auth-submit" disabled={isSubmitting} type="submit">
          {isSubmitting ? 'Sending…' : 'Send reset link'}
        </button>
      </form>
    </AuthPanel>
  )
}
