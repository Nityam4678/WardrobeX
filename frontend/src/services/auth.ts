import {
  api,
  type ApiResponse,
  type AuthSession,
  type AuthUser,
  setApiAccessToken,
} from './api'

let initializationRequest: Promise<AuthSession | null> | null = null

export interface Credentials {
  email: string
  password: string
}

export interface RegistrationInput extends Credentials {
  name: string
}

export async function register(input: RegistrationInput): Promise<AuthSession> {
  const { data } = await api.post<ApiResponse<AuthSession>>('/auth/register', input)
  setApiAccessToken(data.data.accessToken)
  return data.data
}

export async function login(input: Credentials): Promise<AuthSession> {
  const { data } = await api.post<ApiResponse<AuthSession>>('/auth/login', input)
  setApiAccessToken(data.data.accessToken)
  return data.data
}

export function refreshSession(): Promise<AuthSession | null> {
  const request = (initializationRequest ??= api
    .post<ApiResponse<AuthSession>>('/auth/refresh')
    .then((response) => {
      if (response.status === 204) {
        setApiAccessToken(null)
        return null
      }
      setApiAccessToken(response.data.data.accessToken)
      return response.data.data
    })
    .finally(() => {
      initializationRequest = null
    }))

  return request
}

export async function logout(): Promise<void> {
  await api.post('/auth/logout')
  setApiAccessToken(null)
}

export async function requestPasswordReset(email: string): Promise<string> {
  const { data } = await api.post<ApiResponse<{ message: string }>>(
    '/auth/forgot-password',
    {
      email,
    },
  )
  return data.data.message
}

export async function resetPassword(token: string, password: string): Promise<void> {
  await api.post('/auth/reset-password', { token, password })
}

export async function getProfile(): Promise<AuthUser> {
  const { data } = await api.get<ApiResponse<AuthUser>>('/users/profile')
  return data.data
}

export async function updateProfile(name: string): Promise<AuthUser> {
  const { data } = await api.put<ApiResponse<AuthUser>>('/users/profile', { name })
  return data.data
}
