import type {
  CompaniesListResponse,
  CreateSudokuCardRequest,
  CreateUserRequest,
  DailySudokuResponse,
  EventFilters,
  EventItem,
  EventPayload,
  EventsListResponse,
  HealthResponse,
  LoginRequest,
  LoginResponse,
  RatingWeights,
  RatingWeightsResponse,
  SudokuCard,
  SudokuMoveRequest,
  SudokuMoveResponse,
  UploadEventsResponse,
  User,
  UsersListResponse,
  UserStats,
} from '../types/api'

const TOKEN_STORAGE_KEY = 'omskodoku_token'

export function getStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY)
  } catch {
    return null
  }
}

export function setStoredToken(token: string | null): void {
  try {
    if (token) {
      localStorage.setItem(TOKEN_STORAGE_KEY, token)
    } else {
      localStorage.removeItem(TOKEN_STORAGE_KEY)
    }
  } catch {
    // Ignore storage errors in restricted environments
  }
}

export class ApiError extends Error {
  status: number
  detail?: string

  constructor(status: number, message: string, detail?: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.detail = detail
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken()
  const headers = new Headers(options.headers)

  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`)
  }

  const isFormData = options.body instanceof FormData
  if (!isFormData && options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }

  let response: Response
  try {
    response = await fetch(path, {
      ...options,
      headers,
    })
  } catch {
    throw new ApiError(0, 'Не удалось подключиться к серверу API')
  }

  const contentType = response.headers.get('content-type') || ''
  const isJson = contentType.includes('application/json')
  const data = isJson ? await response.json().catch(() => null) : await response.text().catch(() => '')

  if (!response.ok) {
    const detail =
      data && typeof data === 'object' && 'detail' in data
        ? typeof data.detail === 'string'
          ? data.detail
          : JSON.stringify(data.detail)
        : data && typeof data === 'object' && 'message' in data && typeof data.message === 'string'
          ? data.message
          : typeof data === 'string' && data
            ? data
            : `Ошибка HTTP ${response.status}`
    throw new ApiError(response.status, detail, detail)
  }

  return data as T
}

function buildQuery(params: Record<string, string | undefined>): string {
  const searchParams = new URLSearchParams()
  Object.entries(params).forEach(([key, value]) => {
    if (value && value.trim()) {
      searchParams.set(key, value.trim())
    }
  })
  const query = searchParams.toString()
  return query ? `?${query}` : ''
}

export const api = {
  health: () => request<HealthResponse>('/api/health'),

  // Auth & Users
  login: (payload: LoginRequest) =>
    request<LoginResponse>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  requestEmailCode: (payload: { email: string; full_name?: string }) =>
    request<{
      status: string
      email: string
      expires_in_sec: number
      delivery: 'yandex_mcp' | 'yandex_smtp_password' | 'yandex_smtp_xoauth2' | 'dev_fallback'
      dev_code?: string
      reason?: string
    }>('/api/auth/email/request-code', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  verifyEmailCode: (payload: { email: string; code: string }) =>
    request<LoginResponse>('/api/auth/email/verify-code', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getUsers: () => request<UsersListResponse>('/api/users'),

  createUser: (payload: CreateUserRequest) =>
    request<User & { status?: string; message?: string }>('/api/users', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Events
  getEvents: (filters: EventFilters = {}) => {
    const query = buildQuery({
      search: filters.search,
      month_label: filters.month_label,
      target_audience: filters.target_audience,
      organizer: filters.organizer,
      date_from: filters.date_from,
      date_to: filters.date_to,
    })
    return request<EventsListResponse>(`/api/events${query}`)
  },

  createEvent: (payload: EventPayload) =>
    request<EventItem & { message?: string }>('/api/events', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateEvent: (id: number, payload: EventPayload) =>
    request<EventItem & { message?: string }>(`/api/events/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  uploadEventsFile: (file: File) => {
    const formData = new FormData()
    formData.append('file', file)
    return request<UploadEventsResponse>('/api/events/upload', {
      method: 'POST',
      body: formData,
    })
  },

  getPendingEvents: () => request<EventsListResponse>('/api/events/pending'),

  approveEvent: (id: number) =>
    request<{ id: number; status: string; message?: string }>(`/api/events/${id}/approve`, {
      method: 'PATCH',
    }),

  // Companies & Rating
  getCompanies: () => request<CompaniesListResponse>('/api/companies'),

  syncCompanies: () =>
    request<{ synced_count?: number; total?: number; status?: string; message?: string }>(
      '/api/companies/sync',
      { method: 'POST' },
    ),

  getRatingWeights: () => request<RatingWeightsResponse>('/api/rating/weights'),

  updateRatingWeights: (weights: RatingWeights) =>
    request<RatingWeightsResponse>('/api/rating/weights', {
      method: 'PUT',
      body: JSON.stringify({ weights }),
    }),

  // Sudoku 3x3 & Stats
  getDailySudoku: () => request<DailySudokuResponse>('/api/sudoku/daily'),

  makeSudokuMove: (payload: SudokuMoveRequest) =>
    request<SudokuMoveResponse>('/api/sudoku/move', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getSudokuStats: () => request<UserStats>('/api/sudoku/stats'),

  createSudokuCard: (payload: CreateSudokuCardRequest) =>
    request<SudokuCard & { message?: string }>('/api/sudoku/cards', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  approveSudokuCard: (id: number) =>
    request<{ id: number; status: string; message?: string }>(`/api/sudoku/cards/${id}/approve`, {
      method: 'PATCH',
    }),
}
