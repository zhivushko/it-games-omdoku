import { Fragment, useCallback, useEffect, useMemo, useState } from 'react'
import { api } from '../api/client'
import { useAuth } from '../context/AuthContext'
import { DomainIcon } from './DomainIcon'
import type {
  CompletedFact,
  SudokuCard,
  SudokuGridResponse,
  SudokuGridSummary,
  SudokuMoveResponse,
  UserStats,
} from '../types/api'

interface SudokuTabProps {
  onOpenAuth?: () => void
}

interface LastMoveInfo extends SudokuMoveResponse {
  cardTitle: string
  sourceUrl?: string | null
}

const LOCAL_STATS_KEY = 'omdoku_local_stats'

function loadLocalStats(): UserStats {
  try {
    const raw = localStorage.getItem(LOCAL_STATS_KEY)
    if (raw) return JSON.parse(raw) as UserStats
  } catch {
    // ignore
  }
  return {
    games_played: 0,
    wins_count: 0,
    win_rate_pct: 0,
    accuracy_pct: 0,
    avg_solve_time_sec: 0,
    best_solve_time_sec: null,
    intellect_rating: 1000,
    current_streak_days: 0,
  }
}

function saveLocalStats(stats: UserStats): void {
  try {
    localStorage.setItem(LOCAL_STATS_KEY, JSON.stringify(stats))
  } catch {
    // ignore
  }
}

function formatSeconds(sec: number | null | undefined): string {
  if (sec === null || sec === undefined || Number.isNaN(sec)) return '—'
  const rounded = Math.round(sec)
  const mins = Math.floor(rounded / 60)
  const rem = rounded % 60
  return mins > 0 ? `${mins} м ${rem} с` : `${rem} с`
}

export function SudokuTab({ onOpenAuth }: SudokuTabProps) {
  const { user, isAuthenticated } = useAuth()

  const [gridsList, setGridsList] = useState<SudokuGridSummary[]>([])
  const [grid, setGrid] = useState<SudokuGridResponse | null>(null)
  const [stats, setStats] = useState<UserStats>(() => loadLocalStats())
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [placedCards, setPlacedCards] = useState<Record<string, SudokuCard>>({})
  const [selectedCardId, setSelectedCardId] = useState<number | null>(null)
  const [wrongCellKey, setWrongCellKey] = useState<string | null>(null)
  const [submittingMove, setSubmittingMove] = useState(false)
  const [gameStatus, setGameStatus] = useState<'in_progress' | 'won' | 'deadlock'>('in_progress')
  const [lastMove, setLastMove] = useState<LastMoveInfo | null>(null)
  const [startedAtMs, setStartedAtMs] = useState<number>(Date.now())

  // Pop-up modal for facts when completing a row or column (3/3)
  const [factQueue, setFactQueue] = useState<CompletedFact[]>([])
  const activeFact = factQueue[0] ?? null

  const refreshStats = useCallback(async () => {
    if (!isAuthenticated) {
      setStats(loadLocalStats())
      return
    }
    try {
      const serverStats = await api.getSudokuStats()
      setStats(serverStats)
    } catch {
      // ignore
    }
  }, [isAuthenticated])

  const loadGrid = useCallback(async (opts?: { grid_id?: number; exclude_grid_id?: number }) => {
    setLoading(true)
    setError(null)
    try {
      const [listRes, gridRes] = await Promise.all([
        api.getSudokuGrids(),
        api.getSudokuGrid(opts),
      ])
      setGridsList(listRes.items)
      setGrid(gridRes)
      setPlacedCards({})
      setSelectedCardId(gridRes.deck[0]?.id ?? null)
      setGameStatus('in_progress')
      setLastMove(null)
      setFactQueue([])
      setStartedAtMs(Date.now())
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось загрузить сетку 3×3')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadGrid()
  }, [loadGrid])

  useEffect(() => {
    void refreshStats()
  }, [refreshStats, user?.id])

  const placedCardIds = useMemo(
    () => new Set(Object.values(placedCards).map((card) => card.id)),
    [placedCards],
  )

  const remainingDeck = useMemo(
    () => (grid?.deck ?? []).filter((card) => !placedCardIds.has(card.id)),
    [grid, placedCardIds],
  )

  const selectedCard = useMemo(
    () => remainingDeck.find((card) => card.id === selectedCardId) ?? null,
    [remainingDeck, selectedCardId],
  )

  const completedRows = useMemo(() => {
    const done = new Set<number>()
    for (let r = 0; r < 3; r++) {
      if (placedCards[`${r}-0`] && placedCards[`${r}-1`] && placedCards[`${r}-2`]) done.add(r)
    }
    return done
  }, [placedCards])

  const completedCols = useMemo(() => {
    const done = new Set<number>()
    for (let c = 0; c < 3; c++) {
      if (placedCards[`0-${c}`] && placedCards[`1-${c}`] && placedCards[`2-${c}`]) done.add(c)
    }
    return done
  }, [placedCards])

  const handlePlaceCard = async (row: number, col: number, cardOverride?: SudokuCard) => {
    const card = cardOverride ?? selectedCard
    if (!grid || !card || submittingMove || gameStatus !== 'in_progress') return

    const cellKey = `${row}-${col}`
    if (placedCards[cellKey]) return

    setSubmittingMove(true)
    setError(null)
    try {
      const result = await api.makeSudokuMove({
        session_id: grid.session_id,
        grid_id: grid.grid_id,
        card_id: card.id,
        cell_row: row,
        cell_col: col,
      })

      setLastMove({
        ...result,
        cardTitle: card.title,
        sourceUrl: card.source_url,
      })

      if (result.is_correct) {
        const nextPlaced = { ...placedCards, [cellKey]: card }
        setPlacedCards(nextPlaced)
        const nextRemaining = grid.deck.filter(
          (item) => item.id !== card.id && !Object.values(nextPlaced).some((p) => p.id === item.id),
        )
        setSelectedCardId(nextRemaining[0]?.id ?? null)

        if (result.completed_facts && result.completed_facts.length > 0) {
          setFactQueue((prev) => [...prev, ...result.completed_facts!])
        }
      } else {
        setWrongCellKey(cellKey)
        window.setTimeout(() => setWrongCellKey(null), 500)
      }

      setGameStatus(result.game_status)

      if (result.game_status === 'won' || result.game_status === 'deadlock') {
        if (isAuthenticated) {
          void refreshStats()
        } else {
          const elapsed = Math.max(1, Math.round((Date.now() - startedAtMs) / 1000))
          const prev = loadLocalStats()
          const nextGames = prev.games_played + 1
          const nextWins = prev.wins_count + (result.game_status === 'won' ? 1 : 0)
          const nextAvg =
            result.game_status === 'won'
              ? Math.round(((prev.avg_solve_time_sec * prev.wins_count + elapsed) / nextWins) * 10) / 10
              : prev.avg_solve_time_sec
          const nextBest =
            result.game_status === 'won'
              ? prev.best_solve_time_sec === null
                ? elapsed
                : Math.min(prev.best_solve_time_sec, elapsed)
              : prev.best_solve_time_sec
          const updated: UserStats = {
            ...prev,
            games_played: nextGames,
            wins_count: nextWins,
            win_rate_pct: Math.round((nextWins / nextGames) * 1000) / 10,
            avg_solve_time_sec: nextAvg,
            best_solve_time_sec: nextBest,
            intellect_rating: 1000 + nextWins * 25 + (result.game_status === 'won' ? Math.max(0, 15 - Math.floor(elapsed / 15)) : 0),
            current_streak_days: nextWins > 0 ? Math.max(1, prev.current_streak_days) : 0,
          }
          saveLocalStats(updated)
          setStats(updated)
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка при проверке хода')
    } finally {
      setSubmittingMove(false)
    }
  }

  return (
    <div className="stack-lg">
      <div className="page-header-row">
        <div>
          <h2 className="page-title">Сетка 3×3 • {grid?.title ?? 'Загрузка...'}</h2>
          <p className="page-subtitle">
            Расставьте 9 карточек на пересечении категорий. Закройте строку или столбец (3/3), чтобы открыть факт об ИТ в Омске!
          </p>
        </div>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => void loadGrid({ exclude_grid_id: grid?.grid_id })}
          disabled={loading}
        >
          Новая сетка ↻
        </button>
      </div>

      {/* Switcher between all 5 grid variants */}
      {gridsList.length > 0 && (
        <div className="variant-bar">
          {gridsList.map((item, idx) => (
            <button
              key={item.id}
              type="button"
              className={`chip-btn ${grid?.grid_id === item.id ? 'chip-btn--active' : ''}`}
              onClick={() => void loadGrid({ grid_id: item.id })}
            >
              #{idx + 1} {item.title}
            </button>
          ))}
        </div>
      )}

      {error && <div className="alert alert--error">{error}</div>}

      {gameStatus === 'won' && (
        <div className="alert alert--success" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
          <span>🎉 Отлично! Вы полностью собрали сетку «{grid?.title}»!</span>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => void loadGrid({ exclude_grid_id: grid?.grid_id })}
          >
            Играть следующую сетку →
          </button>
        </div>
      )}

      {gameStatus === 'deadlock' && (
        <div className="alert alert--warn">
          Тупиковая ситуация (deadlock): для оставшихся карт нет доступных ячеек. Нажмите «Новая сетка».
        </div>
      )}

      <div className="sudoku-layout">
        {/* 3x3 Grid */}
        <section className="panel">
          <div className="panel-header">
            <h3 className="panel-title">Игровое поле 3×3</h3>
            <span className="pill-counter">Собрано: {Object.keys(placedCards).length} / 9</span>
          </div>

          {loading ? (
            <div className="empty-state">Загрузка сетки 3×3...</div>
          ) : grid && grid.row_cats.length === 3 && grid.col_cats.length === 3 ? (
            <div className="sudoku-board">
              <div className="sudoku-corner">Строка \ Столбец</div>
              {grid.col_cats.map((colCat, colIdx) => (
                <div
                  key={`col-${colIdx}`}
                  className={`sudoku-col-header ${completedCols.has(colIdx) ? 'sudoku-axis-header--done' : ''}`}
                >
                  {completedCols.has(colIdx) ? '✓ ' : ''}
                  {colCat}
                </div>
              ))}

              {grid.row_cats.map((rowCat, rowIdx) => (
                <Fragment key={`row-${rowIdx}`}>
                  <div
                    className={`sudoku-row-header ${completedRows.has(rowIdx) ? 'sudoku-axis-header--done' : ''}`}
                  >
                    {completedRows.has(rowIdx) ? '✓ ' : ''}
                    {rowCat}
                  </div>
                  {grid.col_cats.map((_, colIdx) => {
                    const cellKey = `${rowIdx}-${colIdx}`
                    const placed = placedCards[cellKey]
                    const isWrong = wrongCellKey === cellKey

                    return (
                      <button
                        key={cellKey}
                        type="button"
                        className={`sudoku-cell ${placed ? 'sudoku-cell--filled card-pop' : ''} ${isWrong ? 'sudoku-cell--wrong' : ''} ${!placed && selectedCard ? 'sudoku-cell--selectable' : ''}`}
                        onClick={() => void handlePlaceCard(rowIdx, colIdx)}
                        onDragOver={(e) => {
                          if (!placed && gameStatus === 'in_progress') e.preventDefault()
                        }}
                        onDrop={(e) => {
                          e.preventDefault()
                          const cardId = Number(e.dataTransfer.getData('text/plain'))
                          const dragged = remainingDeck.find((c) => c.id === cardId)
                          if (dragged) void handlePlaceCard(rowIdx, colIdx, dragged)
                        }}
                        disabled={Boolean(placed) || submittingMove || gameStatus !== 'in_progress'}
                      >
                        {placed ? (
                          <>
                            <span className="card-icon-badge card-icon-badge--ok">
                              <DomainIcon domain={placed.it_domain} size={16} />
                            </span>
                            <span className="sudoku-cell-title">{placed.title}</span>
                            <span className="sudoku-cell-domain">{placed.it_domain}</span>
                          </>
                        ) : (
                          <span className="sudoku-cell-placeholder">{selectedCard ? '+ Поставить' : 'Пусто'}</span>
                        )}
                      </button>
                    )
                  })}
                </Fragment>
              ))}
            </div>
          ) : (
            <div className="empty-state">Сетка 3×3 пока не загружена.</div>
          )}
        </section>

        {/* Deck */}
        <aside className="panel">
          <div className="panel-header">
            <h3 className="panel-title">Колода карт</h3>
            <span className="pill-counter pill-counter--amber">Осталось: {remainingDeck.length}</span>
          </div>
          <p className="modal-subtitle" style={{ marginBottom: '0.75rem' }}>
            Кликните карточку и выберите ячейку (или перетащите мышью).
          </p>

          {remainingDeck.length === 0 ? (
            <div className="empty-state">Все 9 карточек расставлены!</div>
          ) : (
            <div className="deck-list">
              {remainingDeck.map((card, idx) => {
                const isSelected = card.id === selectedCardId
                return (
                  <button
                    key={card.id}
                    type="button"
                    draggable={gameStatus === 'in_progress'}
                    onDragStart={(e) => {
                      e.dataTransfer.setData('text/plain', String(card.id))
                      setSelectedCardId(card.id)
                    }}
                    className={`deck-card deck-card-enter ${isSelected ? 'deck-card--selected' : ''}`}
                    style={{ animationDelay: `${idx * 35}ms` }}
                    onClick={() => setSelectedCardId(card.id)}
                  >
                    <div className="deck-card-row">
                      <span className="card-icon-badge">
                        <DomainIcon domain={card.it_domain} size={18} />
                      </span>
                      <div>
                        <div className="deck-card-title">{card.title}</div>
                        <div className="deck-card-meta">{card.it_domain}</div>
                      </div>
                    </div>
                  </button>
                )
              })}
            </div>
          )}
        </aside>
      </div>

      {/* Last Move Explanation */}
      <section className="panel">
        <h3 className="panel-title" style={{ marginBottom: '0.5rem' }}>
          Объяснение хода
        </h3>
        {lastMove ? (
          <div className={`alert ${lastMove.is_correct ? 'alert--success' : 'alert--error'}`}>
            <strong>{lastMove.is_correct ? '✓ Верный ход' : '✕ Неверный ход'}:</strong> {lastMove.cardTitle} —{' '}
            {lastMove.explanation}
          </div>
        ) : (
          <p className="modal-subtitle">
            Сделайте первый ход — здесь появится объяснение карточки, а при закрытии строки или столбца откроется факт об ИТ в Омске.
          </p>
        )}
      </section>

      {/* Player Stats */}
      <section className="panel">
        <div className="panel-header">
          <div>
            <h3 className="panel-title">
              {isAuthenticated ? `Статистика аккаунта • ${user?.full_name || user?.username}` : 'Статистика игрока'}
            </h3>
            <p className="modal-subtitle">
              {isAuthenticated
                ? `Учётная запись: ${user?.username}`
                : 'Сохраняется локально в браузере. Войдите по почте для синхронизации с аккаунтом.'}
            </p>
          </div>
          {!isAuthenticated && onOpenAuth && (
            <button type="button" className="btn btn-primary btn-sm" onClick={onOpenAuth}>
              Войти по почте
            </button>
          )}
        </div>

        <div className="stats-grid">
          <div className="stat-tile">
            <div className="stat-label">Рейтинг интеллекта</div>
            <div className="stat-value stat-value--accent">{stats.intellect_rating}</div>
          </div>
          <div className="stat-tile">
            <div className="stat-label">Побед / Партий</div>
            <div className="stat-value">
              {stats.wins_count} / {stats.games_played}
            </div>
          </div>
          <div className="stat-tile">
            <div className="stat-label">Процент побед</div>
            <div className="stat-value">{stats.win_rate_pct !== undefined ? `${stats.win_rate_pct}%` : '—'}</div>
          </div>
          <div className="stat-tile">
            <div className="stat-label">Среднее время</div>
            <div className="stat-value">{formatSeconds(stats.avg_solve_time_sec)}</div>
          </div>
          <div className="stat-tile">
            <div className="stat-label">Лучшее время</div>
            <div className="stat-value">{formatSeconds(stats.best_solve_time_sec)}</div>
          </div>
        </div>
      </section>

      {/* Fact Modal on Row/Column Completion */}
      {activeFact && (
        <div
          className="modal-backdrop"
          onClick={() => setFactQueue((prev) => prev.slice(1))}
          role="dialog"
          aria-modal="true"
        >
          <div className="modal-card fact-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <span className="pill-counter" style={{ marginBottom: '0.5rem', display: 'inline-block' }}>
                  {activeFact.type === 'row' ? 'Линия 3/3 • Строка' : 'Линия 3/3 • Столбец'}
                </span>
                <h3 className="modal-title">{activeFact.title}</h3>
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setFactQueue((prev) => prev.slice(1))}
                aria-label="Закрыть"
              >
                ✕
              </button>
            </div>
            <p className="fact-modal-text">{activeFact.fact}</p>
            <div className="modal-actions">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setFactQueue((prev) => prev.slice(1))}
              >
                {factQueue.length > 1 ? `Следующий факт (${factQueue.length - 1}) →` : 'Круто, продолжить игру'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
