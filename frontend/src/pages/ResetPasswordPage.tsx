import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { AuthPanel } from '../components/AuthPanel'
import { resetPassword } from '../services/auth'
import { getApiErrorMessage } from '../utils/apiError'

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const token = searchParams.get('token') ?? ''
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setIsSubmitting(true)
    try {
      await resetPassword(token, password)
      navigate('/login?passwordReset=1', { replace: true })
    } catch (submitError) {
      setError(getApiErrorMessage(submitError, 'Unable to reset your password.'))
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <AuthPanel
      description="Choose a new password with at least 12 characters."
      eyebrow="A fresh start"
      footer={
        <>
          Need a new link? <Link to="/forgot-password">Request another</Link>
        </>
      }
      title="Set a new password."
    >
      <form className="auth-form" onSubmit={handleSubmit}>
        {error && (
          <p className="auth-message" role="alert">
            {error}
          </p>
        )}
        {!token && (
          <p className="auth-message" role="alert">
            This reset link is incomplete. Request a new one to continue.
          </p>
        )}
        <div className="auth-field">
          <label htmlFor="reset-password">New password</label>
          <input
            autoComplete="new-password"
            autoFocus
            id="reset-password"
            minLength={12}
            maxLength={72}
            onChange={(event) => setPassword(event.target.value)}
            required
            type="password"
            value={password}
          />
        </div>
        <button className="auth-submit" disabled={isSubmitting || !token} type="submit">
          {isSubmitting ? 'Updating…' : 'Update password'}
        </button>
      </form>
    </AuthPanel>
  )
}
