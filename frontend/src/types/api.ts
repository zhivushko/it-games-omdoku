export type UserRole = 'guest' | 'player' | 'partner' | 'moderator' | 'admin'

export type TabId = 'events' | 'companies' | 'sudoku' | 'admin'

export interface User {
  id: number
  username: string
  full_name: string
  role: UserRole
}

export interface LoginRequest {
  username: string
  password: string
}

export interface EmailCodeRequest {
  email: string
  full_name?: string
}

export interface EmailCodeRequestResponse {
  status: string
  email: string
  expires_in_sec: number
  delivery: 'yandex_mcp' | 'yandex_smtp_password' | 'yandex_smtp_xoauth2' | 'dev_fallback'
  dev_code?: string
}

export interface EmailCodeVerifyRequest {
  email: string
  code: string
}

export interface LoginResponse {
  access_token?: string
  token_type?: string
  user?: User
  status?: string
  message?: string
}

export interface UsersListResponse {
  items: User[]
  total: number
  status?: string
}

export interface CreateUserRequest {
  username: string
  password: string
  full_name: string
  role: Exclude<UserRole, 'guest'>
}

export interface EventItem {
  id: number
  title: string
  date_start: string
  date_end: string
  month_label: string
  target_audience: string
  description: string
  organizer: string
  status: 'approved' | 'pending' | string
  is_recommended?: boolean
  created_by?: number | null
}

export interface EventsListResponse {
  items: EventItem[]
  total: number
  nearest_event_id: number | null
  status?: string
}

export interface EventFilters {
  search?: string
  month_label?: string
  target_audience?: string
  organizer?: string
  date_from?: string
  date_to?: string
}

export interface EventPayload {
  title: string
  date_start: string
  date_end: string
  month_label: string
  target_audience: string
  description: string
  organizer: string
}

export interface UploadEventsResponse {
  imported_count?: number
  status?: string
  message?: string
}

export interface CompanyMetrics {
  total_events: number
  last_year_events: number
  total_days: number
  last_year_days: number
  unique_audiences: number
}

export interface CompanyItem {
  id: number
  inn: string
  name: string
  region: string
  accreditation_status: string
  rating_score: number
  is_top10: boolean
  metrics?: CompanyMetrics
}

export interface CompaniesListResponse {
  items: CompanyItem[]
  total: number
  status?: string
}

export interface RatingWeights {
  w_total_events: number
  w_last_year_events: number
  w_total_days: number
  w_last_year_days: number
  w_unique_audiences: number
}

export interface RatingWeightsResponse {
  weights: RatingWeights
  status?: string
  message?: string
}

export interface UserStats {
  games_played: number
  wins_count: number
  avg_solve_time_sec: number
  best_solve_time_sec: number | null
  intellect_rating: number
  current_streak_days: number
  win_rate_pct?: number
  accuracy_pct?: number
  status?: string
}

export interface SudokuCard {
  id: number
  title: string
  it_domain: string
  source_url?: string | null
  row_cat?: string
  col_cat?: string
  explanation?: string
  status?: string
}

export interface DailySudokuResponse {
  grid_id: number
  session_id?: number
  play_date: string
  row_cats: string[]
  col_cats: string[]
  deck: SudokuCard[]
  status?: string
}

export interface SudokuMoveRequest {
  session_id: number
  grid_id: number
  card_id: number
  cell_row: number
  cell_col: number
}

export interface SudokuMoveResponse {
  is_correct: boolean
  explanation: string
  game_status: 'in_progress' | 'won' | 'deadlock'
  it_domain?: string
  session_id?: number
  status?: string
}

export interface CreateSudokuCardRequest {
  title: string
  row_cat: string
  col_cat: string
  it_domain: string
  explanation: string
  source_url: string
}

export interface HealthResponse {
  status: string
  service?: string
}
