import { useEffect, useState } from 'react'
import { api } from '../api/client'
import { useAuth } from '../context/AuthContext'
import type { OpportunityItem, ProfileStatsResponse, TabId } from '../types/api'
import { DomainIcon } from './DomainIcon'

interface ProfileTabProps {
  onNavigateTab: (tab: TabId) => void
}

function formatSeconds(sec: number | null | undefined): string {
  if (sec === null || sec === undefined || Number.isNaN(sec) || sec <= 0) return '—'
  const rounded = Math.round(sec)
  const mins = Math.floor(rounded / 60)
  const rem = rounded % 60
  return mins > 0 ? `${mins} м ${rem} с` : `${rem} с`
}

export function ProfileTab({ onNavigateTab }: ProfileTabProps) {
  const { user, isAuthenticated, loginWithYandex } = useAuth()
  const [stats, setStats] = useState<ProfileStatsResponse | null>(null)
  const [opportunities, setOpportunities] = useState<OpportunityItem[]>([])
  const [appliedIds, setAppliedIds] = useState<Record<number, boolean>>({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    setLoading(true)
    setError(null)
    Promise.all([api.getProfileStats(), api.getOpportunities()])
      .then(([statsRes, oppRes]) => {
        setStats(statsRes)
        setOpportunities(oppRes.items)
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Не удалось загрузить профиль'))
      .finally(() => setLoading(false))
  }, [user?.id])

  const rating = stats?.intellect_rating ?? 1000

  return (
    <div className="stack-lg">
      <div className="page-header-row">
        <div>
          <h2 className="page-title">
            {isAuthenticated ? `Профиль • ${user?.full_name || user?.username}` : 'Профиль игрока'}
          </h2>
          <p className="page-subtitle">
            {isAuthenticated
              ? `Яндекс ID: ${user?.username} — единый рейтинг интеллекта по всем 4 играм и карьерные возможности Омска`
              : 'Вы играете без авторизации — статистика не сохраняется. Войдите через Яндекс ID, чтобы копить рейтинг и открывать возможности.'}
          </p>
        </div>
        {!isAuthenticated && (
          <button type="button" className="btn btn-primary" onClick={loginWithYandex}>
            Войти через Яндекс ID
          </button>
        )}
      </div>

      {error && <div className="alert alert--error">{error}</div>}

      {/* Unified Stats across all 4 games */}
      <section className="panel">
        <div className="panel-header">
          <div>
            <h3 className="panel-title">Общая статистика по всем играм</h3>
            <p className="modal-subtitle">
              Сетка 3×3 (+25 и бонус скорости), Wordle (+20 и бонус за попытки), Ситуации (+25 и точность), Тест (+15)
            </p>
          </div>
          {stats?.by_game.quiz.recommended_profession && (
            <span className="pill-counter">
              Рекомендация: {stats.by_game.quiz.recommended_profession}
            </span>
          )}
        </div>

        {loading ? (
          <div className="empty-state">Загрузка статистики...</div>
        ) : (
          <>
            <div className="stats-grid">
              <div className="stat-tile">
                <div className="stat-label">Рейтинг интеллекта</div>
                <div className="stat-value stat-value--accent">{rating}</div>
              </div>
              <div className="stat-tile">
                <div className="stat-label">Побед / Всего игр</div>
                <div className="stat-value">
                  {stats?.wins_count ?? 0} / {stats?.games_played ?? 0}
                </div>
              </div>
              <div className="stat-tile">
                <div className="stat-label">Процент побед</div>
                <div className="stat-value">{stats ? `${stats.win_rate_pct}%` : '0%'}</div>
              </div>
              <div className="stat-tile">
                <div className="stat-label">Точность в 3×3</div>
                <div className="stat-value">{stats ? `${stats.accuracy_pct}%` : '0%'}</div>
              </div>
              <div className="stat-tile">
                <div className="stat-label">Среднее время 3×3</div>
                <div className="stat-value">{formatSeconds(stats?.avg_solve_time_sec)}</div>
              </div>
              <div className="stat-tile">
                <div className="stat-label">Лучшее время 3×3</div>
                <div className="stat-value">{formatSeconds(stats?.best_solve_time_sec)}</div>
              </div>
            </div>

            <div className="profile-games-grid">
              <button type="button" className="profile-game-tile" onClick={() => onNavigateTab('sudoku')}>
                <div className="profile-game-title">Сетка 3×3</div>
                <div className="profile-game-score">
                  {stats?.by_game.sudoku.wins ?? 0} побед из {stats?.by_game.sudoku.played ?? 0}
                </div>
              </button>
              <button type="button" className="profile-game-tile" onClick={() => onNavigateTab('wordle')}>
                <div className="profile-game-title">Wordle («ИТ-слово»)</div>
                <div className="profile-game-score">
                  {stats?.by_game.wordle.wins ?? 0} угадано из {stats?.by_game.wordle.played ?? 0}
                </div>
              </button>
              <button type="button" className="profile-game-tile" onClick={() => onNavigateTab('situations')}>
                <div className="profile-game-title">Ситуации</div>
                <div className="profile-game-score">
                  {stats?.by_game.situations.wins ?? 0} идеально из {stats?.by_game.situations.played ?? 0}
                </div>
              </button>
              <button type="button" className="profile-game-tile" onClick={() => onNavigateTab('quiz')}>
                <div className="profile-game-title">Тест: ИТ-специальность</div>
                <div className="profile-game-score">
                  {stats?.by_game.quiz.recommended_profession ?? `Пройдено: ${stats?.by_game.quiz.completed ?? 0}`}
                </div>
              </button>
            </div>
          </>
        )}
      </section>

      {/* My Opportunities */}
      <section className="panel">
        <div className="panel-header">
          <div>
            <h3 className="panel-title">Мои возможности</h3>
            <p className="modal-subtitle">
              Вакансии, стажировки и практики в ИТ-компаниях и лабораториях Омска
            </p>
          </div>
          <span className="pill-counter">{opportunities.length} предложений</span>
        </div>

        <div className="opportunities-grid">
          {opportunities.map((opp) => {
            const isUnlocked = rating >= opp.min_rating
            const applied = Boolean(appliedIds[opp.id])
            return (
              <article key={opp.id} className="opportunity-card">
                <div className="opportunity-top">
                  <span className="card-icon-badge">
                    <DomainIcon domain={opp.direction} size={18} />
                  </span>
                  <div className="opportunity-badges">
                    <span className="quiz-tech-badge">{opp.kind}</span>
                    <span className={`opp-rating-pill ${isUnlocked ? 'opp-rating-pill--ok' : ''}`}>
                      {isUnlocked ? '✓ Доступно' : `Рейтинг от ${opp.min_rating}`}
                    </span>
                  </div>
                </div>

                <h4 className="opportunity-title">{opp.title}</h4>
                <div className="opportunity-meta">
                  <strong>{opp.company}</strong> • {opp.work_format}
                </div>
                <p className="opportunity-desc">{opp.description}</p>

                <div className="quiz-stack-row" style={{ marginBottom: '0.9rem' }}>
                  {opp.stack.map((tag) => (
                    <span key={tag} className="opp-stack-tag">
                      {tag}
                    </span>
                  ))}
                </div>

                <div style={{ marginTop: 'auto' }}>
                  <button
                    type="button"
                    className={`btn btn-sm ${applied ? 'btn-secondary' : 'btn-primary'}`}
                    onClick={() => setAppliedIds((prev) => ({ ...prev, [opp.id]: true }))}
                    disabled={applied}
                  >
                    {applied ? '✓ Отклик отправлен' : 'Откликнуться'}
                  </button>
                </div>
              </article>
            )
          })}
        </div>
      </section>
    </div>
  )
}
