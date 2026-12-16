export type UserRole = 'guest' | 'player'

export type TabId = 'home' | 'sudoku' | 'wordle' | 'situations' | 'quiz' | 'profile'

export interface User {
  id: number
  username: string
  full_name: string
  role: UserRole
}

export interface HealthResponse {
  status: string
  service?: string
}

export interface UserStats {
  games_played: number
  wins_count: number
  win_rate_pct?: number
  accuracy_pct?: number
  avg_solve_time_sec: number
  best_solve_time_sec: number | null
  intellect_rating: number
  current_streak_days: number
}

export interface SudokuCard {
  id: number
  title: string
  it_domain: string
  source_url?: string | null
}

export interface SudokuGridSummary {
  id: number
  title: string
  row_cats: string[]
  col_cats: string[]
}

export interface SudokuGridResponse {
  grid_id: number
  title: string
  session_id: number
  play_date: string
  row_cats: string[]
  col_cats: string[]
  row_facts: string[]
  col_facts: string[]
  deck: SudokuCard[]
}

export interface CompletedFact {
  type: 'row' | 'col'
  index: number
  title: string
  fact: string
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
  completed_facts?: CompletedFact[]
}

export interface WordlePuzzleItem {
  id: number
  word_length: number
  hint: string
}

export type LetterStatus = 'correct' | 'present' | 'absent'

export interface WordleCheckResponse {
  guess: string
  statuses: LetterStatus[]
  is_win: boolean
  is_finished: boolean
  word?: string
  explanation?: string
  omsk_fact?: string
}

export interface SituationSlot {
  id: string
  label: string
}

export interface SituationCard {
  id: string
  text: string
}

export interface SituationCaseItem {
  id: number
  title: string
  context: string
  slots: SituationSlot[]
  cards: SituationCard[]
}

export interface SituationCheckResponse {
  score: number
  total: number
  is_all_correct: boolean
  slot_results: Record<
    string,
    {
      is_correct: boolean
      chosen_card_id: string | null
      expected_card_id: string
      expected_text: string
    }
  >
  explanation: string
}


export interface ProfileStatsResponse {
  is_authenticated: boolean
  games_played: number
  wins_count: number
  win_rate_pct: number
  accuracy_pct: number
  avg_solve_time_sec: number
  best_solve_time_sec: number | null
  intellect_rating: number
  current_streak_days: number
  by_game: {
    sudoku: { played: number; wins: number }
    wordle: { played: number; wins: number }
    situations: { played: number; wins: number }
    quiz: { completed: number; recommended_profession: string | null }
  }
}

export interface OpportunityItem {
  id: number
  title: string
  company: string
  kind: string
  direction: string
  work_format: string
  stack: string[]
  description: string
  min_rating: number
}
