import type {
  HealthResponse,
  OpportunityItem,
  ProfileStatsResponse,
  SituationCaseItem,
  SituationCheckResponse,
  SudokuGridResponse,
  SudokuGridSummary,
  SudokuMoveRequest,
  SudokuMoveResponse,
  User,
  UserStats,
  WordleCheckResponse,
  WordlePuzzleItem,
} from '../types/api'

const TOKEN_STORAGE_KEY = 'omdoku_token'
export const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '')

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
    // Ignore storage errors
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

  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }

  let response: Response
  try {
    response = await fetch(`${API_BASE}${path}`, { ...options, headers })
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
        : typeof data === 'string' && data
          ? data
          : `Ошибка HTTP ${response.status}`
    throw new ApiError(response.status, detail, detail)
  }

  return data as T
}

export const api = {
  health: () => request<HealthResponse>('/api/health'),

  me: () => request<{ user: User | { id: null; role: 'guest' } }>('/api/auth/me'),

  getYandexLoginUrl: () => `${API_BASE}/api/auth/yandex/login`,

  // Сетка 3×3
  getSudokuGrids: () => request<{ items: SudokuGridSummary[]; total: number }>('/api/sudoku/grids'),

  getSudokuGrid: (params?: { grid_id?: number; exclude_grid_id?: number }) => {
    const qs = new URLSearchParams()
    if (params?.grid_id) qs.set('grid_id', String(params.grid_id))
    if (params?.exclude_grid_id) qs.set('exclude_grid_id', String(params.exclude_grid_id))
    const suffix = qs.toString() ? `?${qs.toString()}` : ''
    return request<SudokuGridResponse>(`/api/sudoku/grid${suffix}`)
  },

  makeSudokuMove: (payload: SudokuMoveRequest) =>
    request<SudokuMoveResponse>('/api/sudoku/move', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getSudokuStats: () => request<UserStats>('/api/sudoku/stats'),

  // Wordle
  getWordleList: () => request<{ items: WordlePuzzleItem[]; total: number }>('/api/games/wordle'),

  checkWordleGuess: (puzzleId: number, guess: string, attempt: number, solveTimeSec = 0) =>
    request<WordleCheckResponse>(`/api/games/wordle/${puzzleId}/check`, {
      method: 'POST',
      body: JSON.stringify({ guess, attempt, solve_time_sec: solveTimeSec }),
    }),

  // Ситуации
  getSituations: () => request<{ items: SituationCaseItem[]; total: number }>('/api/games/situations'),

  checkSituation: (caseId: number, answers: Record<string, string>, solveTimeSec = 0) =>
    request<SituationCheckResponse>(`/api/games/situations/${caseId}/check`, {
      method: 'POST',
      body: JSON.stringify({ answers, solve_time_sec: solveTimeSec }),
    }),

  completeQuiz: (payload: {
    profession_id: string
    profession_name: string
    top_score: number
    solve_time_sec?: number
  }) =>
    request<{ status: string; saved: boolean }>('/api/games/quiz/complete', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getProfileStats: () => request<ProfileStatsResponse>('/api/profile/stats'),

  getOpportunities: () => request<{ items: OpportunityItem[]; total: number }>('/api/opportunities'),
}
