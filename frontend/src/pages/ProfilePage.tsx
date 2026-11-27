import { useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { AuthUser } from '../services/api'
import { getProfile, updateProfile } from '../services/auth'
import { useAuthStore } from '../store/authStore'
import { getApiErrorMessage } from '../utils/apiError'
import './ProfilePage.css'

export function ProfilePage() {
  const {
    data: user,
    error,
    isPending,
  } = useQuery({
    queryKey: ['profile'],
    queryFn: getProfile,
  })

  return (
    <main className="profile-page">
      <p className="eyebrow">YOUR ACCOUNT</p>
      <h1>Your profile.</h1>
      <p className="profile-intro">The details behind your personal edit.</p>
      {isPending && <p className="profile-notice">Loading your profile…</p>}
      {error && (
        <p className="auth-message" role="alert">
          {getApiErrorMessage(error, 'Unable to load your profile.')}
        </p>
      )}
      {user && <ProfileEditor key={user.id} user={user} />}
      <p className="profile-footnote">
        Your account was created{' '}
        {user ? new Date(user.createdAt).toLocaleDateString() : '…'}.
      </p>
    </main>
  )
}

function ProfileEditor({ user }: { user: AuthUser }) {
  const queryClient = useQueryClient()
  const setUser = useAuthStore((state) => state.setUser)
  const [name, setName] = useState(user.name)
  const [message, setMessage] = useState<string | null>(null)

  const updateMutation = useMutation({
    mutationFn: updateProfile,
    onSuccess: (updatedUser) => {
      setUser(updatedUser)
      queryClient.setQueryData(['profile'], updatedUser)
      setMessage('Your profile has been updated.')
    },
  })

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setMessage(null)
    updateMutation.mutate(name)
  }

  return (
    <form className="profile-form" onSubmit={handleSubmit}>
      <div className="auth-field">
        <label htmlFor="profile-name">Your name</label>
        <input
          autoComplete="name"
          id="profile-name"
          maxLength={80}
          onChange={(event) => setName(event.target.value)}
          required
          value={name}
        />
      </div>
      <div className="auth-field">
        <label htmlFor="profile-email">Email address</label>
        <input id="profile-email" readOnly value={user.email} />
      </div>
      {message && <p className="auth-message is-success">{message}</p>}
      {updateMutation.error && (
        <p className="auth-message" role="alert">
          {getApiErrorMessage(updateMutation.error, 'Unable to update your profile.')}
        </p>
      )}
      <button
        className="auth-submit"
        disabled={updateMutation.isPending || name.trim() === user.name}
        type="submit"
      >
        {updateMutation.isPending ? 'Saving…' : 'Save changes'}
      </button>
    </form>
  )
}
