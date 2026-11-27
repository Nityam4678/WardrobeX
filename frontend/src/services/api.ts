import axios from 'axios'

declare module 'axios' {
  export interface AxiosRequestConfig {
    _retry?: boolean
  }
}

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:4000/api',
  timeout: 10_000,
  headers: { 'Content-Type': 'application/json' },
  withCredentials: true,
})

let accessToken: string | null = null
let refreshRequest: Promise<string | null> | null = null

export function setApiAccessToken(token: string | null): void {
  accessToken = token
}

api.interceptors.request.use((config) => {
  if (accessToken) config.headers.Authorization = `Bearer ${accessToken}`
  return config
})

api.interceptors.response.use(
  (response) => response,
  async (error: unknown) => {
    if (!axios.isAxiosError(error)) return Promise.reject(error)

    const request = error.config
    const isAuthEndpoint = request?.url?.startsWith('/auth/')
    if (error.response?.status !== 401 || !request || request._retry || isAuthEndpoint) {
      return Promise.reject(error)
    }

    request._retry = true
    refreshRequest ??= api
      .post<ApiResponse<AuthSession>>('/auth/refresh')
      .then((response) => {
        if (response.status === 204) {
          setApiAccessToken(null)
          if (typeof window !== 'undefined') {
            window.dispatchEvent(new Event('wardrobex:session-expired'))
          }
          return null
        }
        setApiAccessToken(response.data.data.accessToken)
        return response.data.data.accessToken
      })
      .catch((refreshError: unknown) => {
        if (axios.isAxiosError(refreshError) && refreshError.response?.status === 401) {
          setApiAccessToken(null)
          if (typeof window !== 'undefined') {
            window.dispatchEvent(new Event('wardrobex:session-expired'))
          }
        }
        return null
      })
      .finally(() => {
        refreshRequest = null
      })

    const refreshedToken = await refreshRequest
    if (!refreshedToken) return Promise.reject(error)

    request.headers.Authorization = `Bearer ${refreshedToken}`
    return api.request(request)
  },
)

export interface ApiResponse<T> {
  success: boolean
  data: T
}

export interface AuthSession {
  accessToken: string
  user: AuthUser
}

export interface AuthUser {
  id: string
  name: string
  email: string
  createdAt: string
}
