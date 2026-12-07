import type {
  AuthResponse,
  BriefRecord,
  BriefSummary,
  HealthStatus,
  UpdateBriefPayload,
  User,
} from '../types'

const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '')
const TOKEN_KEY = 'briefready_access_token'

export class ApiError extends Error {
  status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY)
}

export function setStoredToken(token: string | null): void {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token)
  } else {
    localStorage.removeItem(TOKEN_KEY)
  }
}

async function requestJson<T>(
  path: string,
  options: RequestInit = {},
  requireAuth = true,
): Promise<T> {
  const headers = new Headers(options.headers)
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json')
  }

  if (requireAuth) {
    const token = getStoredToken()
    if (token) {
      headers.set('Authorization', `Bearer ${token}`)
    }
  }

  let response: Response
  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers,
    })
  } catch {
    throw new ApiError(
      'Unable to reach the BriefReady backend server. Make sure the FastAPI server is running.',
      0,
    )
  }

  if (!response.ok) {
    let message = `Request failed with status ${response.status}`
    try {
      const errData = await response.json()
      if (typeof errData.detail === 'string') {
        message = errData.detail
      } else if (Array.isArray(errData.detail) && errData.detail[0]?.msg) {
        message = errData.detail.map((d: { msg: string }) => d.msg).join(' ')
      }
    } catch {
      // keep fallback message
    }
    throw new ApiError(message, response.status)
  }

  if (response.status === 204) {
    return undefined as T
  }
  return (await response.json()) as T
}

export const api = {
  health: () => requestJson<HealthStatus>('/api/health', {}, false),

  signup: (payload: {
    full_name: string
    email: string
    password: string
    company: string
  }) =>
    requestJson<AuthResponse>(
      '/api/auth/signup',
      { method: 'POST', body: JSON.stringify(payload) },
      false,
    ),

  login: (payload: { email: string; password: string }) =>
    requestJson<AuthResponse>(
      '/api/auth/login',
      { method: 'POST', body: JSON.stringify(payload) },
      false,
    ),

  me: () => requestJson<User>('/api/auth/me'),

  listBriefs: () => requestJson<BriefSummary[]>('/api/briefs'),

  analyzeRequest: (payload: {
    title: string
    client_name: string
    original_request: string
  }) =>
    requestJson<BriefRecord>('/api/briefs/analyze', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getBrief: (id: number) => requestJson<BriefRecord>(`/api/briefs/${id}`),

  updateBrief: (id: number, payload: UpdateBriefPayload) =>
    requestJson<BriefRecord>(`/api/briefs/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  deleteBrief: (id: number) =>
    requestJson<void>(`/api/briefs/${id}`, { method: 'DELETE' }),
}
