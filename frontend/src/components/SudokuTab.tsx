import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { api } from '../api/client'
import { useAuth } from '../context/AuthContext'
import type {
  CreateSudokuCardRequest,
  DailySudokuResponse,
  SudokuCard,
  SudokuMoveResponse,
  UserStats,
} from '../types/api'

interface SudokuTabProps {
  onNavigateToEvents?: (topic: string) => void
  onOpenAuth?: () => void
}

interface LastMoveInfo extends SudokuMoveResponse {
  cardTitle: string
  sourceUrl?: string | null
}

const EMPTY_CARD_FORM: CreateSudokuCardRequest = {
  title: '',
  row_cat: '',
  col_cat: '',
  it_domain: '',
  explanation: '',
  source_url: '',
}

function formatSeconds(sec: number | null | undefined): string {
  if (sec === null || sec === undefined || Number.isNaN(sec)) return '—'
  const rounded = Math.round(sec)
  const mins = Math.floor(rounded / 60)
  const rem = rounded % 60
  return mins > 0 ? `${mins} м ${rem} с` : `${rem} с`
}

export function SudokuTab({ onNavigateToEvents, onOpenAuth }: SudokuTabProps) {
  const { user, role, isAuthenticated } = useAuth()

  const [daily, setDaily] = useState<DailySudokuResponse | null>(null)
  const [stats, setStats] = useState<UserStats | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [sessionId, setSessionId] = useState<number>(1)
  const [placedCards, setPlacedCards] = useState<Record<string, SudokuCard>>({})
  const [selectedCardId, setSelectedCardId] = useState<number | null>(null)
  const [wrongCellKey, setWrongCellKey] = useState<string | null>(null)
  const [submittingMove, setSubmittingMove] = useState(false)
  const [gameStatus, setGameStatus] = useState<'in_progress' | 'won' | 'deadlock'>('in_progress')
  const [lastMove, setLastMove] = useState<LastMoveInfo | null>(null)

  // Moderator add card form state
  const [cardForm, setCardForm] = useState<CreateSudokuCardRequest>(EMPTY_CARD_FORM)
  const [creatingCard, setCreatingCard] = useState(false)
  const [cardNotice, setCardNotice] = useState<{ type: 'success' | 'error'; text: string; createdCardId?: number } | null>(
    null,
  )
  const [approvingCard, setApprovingCard] = useState(false)

  const loadStats = useCallback(async () => {
    try {
      const data = await api.getSudokuStats()
      setStats(data)
    } catch {
      // Keep previous stats if endpoint fails
    }
  }, [])

  const loadDaily = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [dailyData, statsData] = await Promise.all([api.getDailySudoku(), api.getSudokuStats().catch(() => null)])
      setDaily(dailyData)
      setSessionId(dailyData.session_id ?? 1)
      setPlacedCards({})
      setSelectedCardId(null)
      setGameStatus('in_progress')
      setLastMove(null)
      if (statsData) setStats(statsData)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось загрузить пасьянс дня')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadDaily()
  }, [loadDaily])

  useEffect(() => {
    api
      .getSudokuStats()
      .then((res) => setStats(res))
      .catch(() => {})
  }, [user?.id])

  const placedCardIds = useMemo(
    () => new Set(Object.values(placedCards).map((card) => card.id)),
    [placedCards],
  )

  const remainingDeck = useMemo(
    () => (daily?.deck ?? []).filter((card) => !placedCardIds.has(card.id)),
    [daily, placedCardIds],
  )

  const selectedCard = useMemo(
    () => remainingDeck.find((card) => card.id === selectedCardId) ?? null,
    [remainingDeck, selectedCardId],
  )

  const activeTopic =
    lastMove?.it_domain ||
    selectedCard?.it_domain ||
    daily?.deck?.[0]?.it_domain ||
    daily?.row_cats?.[0] ||
    'ИИ'

  const handlePlaceCard = async (row: number, col: number, cardOverride?: SudokuCard) => {
    const card = cardOverride ?? selectedCard
    if (!daily || !card || submittingMove || gameStatus !== 'in_progress') return

    const cellKey = `${row}-${col}`
    if (placedCards[cellKey]) return

    setSubmittingMove(true)
    setError(null)
    try {
      const result = await api.makeSudokuMove({
        session_id: sessionId,
        grid_id: daily.grid_id,
        card_id: card.id,
        cell_row: row,
        cell_col: col,
      })

      if (result.session_id) {
        setSessionId(result.session_id)
      }

      setLastMove({
        ...result,
        cardTitle: card.title,
        it_domain: result.it_domain || card.it_domain,
        sourceUrl: card.source_url,
      })

      if (result.is_correct) {
        setPlacedCards((prev) => ({ ...prev, [cellKey]: card }))
        setSelectedCardId(null)
      } else {
        setWrongCellKey(cellKey)
        window.setTimeout(() => {
          setWrongCellKey((prev) => (prev === cellKey ? null : prev))
        }, 700)
      }

      if (result.game_status) {
        setGameStatus(result.game_status)
      }

      if (result.game_status === 'won') {
        void loadStats()
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка при проверке хода')
    } finally {
      setSubmittingMove(false)
    }
  }

  const handleCreateCard = async (e: FormEvent) => {
    e.preventDefault()
    if (!cardForm.title.trim() || !cardForm.row_cat.trim() || !cardForm.col_cat.trim()) {
      setCardNotice({ type: 'error', text: 'Заполните название карточки, категорию строки и столбца.' })
      return
    }
    setCreatingCard(true)
    setCardNotice(null)
    try {
      const created = await api.createSudokuCard(cardForm)
      if (created.status === 'stub') {
        setCardNotice({ type: 'error', text: 'Эндпоинт создания карточки пока работает в режиме заглушки.' })
      } else {
        setCardNotice({
          type: 'success',
          text: `Карточка «${cardForm.title}» создана${created.id ? ` (ID: ${created.id})` : ''}.`,
          createdCardId: created.id && created.status !== 'approved' ? created.id : undefined,
        })
        setCardForm(EMPTY_CARD_FORM)
      }
    } catch (err) {
      setCardNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Не удалось добавить карточку',
      })
    } finally {
      setCreatingCard(false)
    }
  }

  const handleApproveCard = async (cardId: number) => {
    setApprovingCard(true)
    try {
      await api.approveSudokuCard(cardId)
      setCardNotice({ type: 'success', text: `Карточка #${cardId} одобрена и доступна для генерации сеток.` })
    } catch (err) {
      setCardNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Не удалось одобрить карточку',
      })
    } finally {
      setApprovingCard(false)
    }
  }

  const isStub = daily?.status === 'stub'
  const hasGrid = Boolean(daily && daily.row_cats.length === 3 && daily.col_cats.length === 3)
  const placedCount = Object.keys(placedCards).length

  return (
    <div className="stack-lg">
      <div className="section-header">
        <div>
          <h2 className="section-title">Пасьянс дня 3×3</h2>
          <p className="section-subtitle">
            Расставьте 9 карточек ИТ-направлений Омска на пересечении категорий строк и столбцов.
            {daily?.play_date ? ` Дата сетки: ${daily.play_date}.` : ''}
          </p>
        </div>

        <button type="button" className="btn btn-secondary btn-sm" onClick={() => void loadDaily()} disabled={loading}>
          {loading ? 'Загрузка...' : 'Начать заново / Обновить'}
        </button>
      </div>

      {isStub && (
        <div className="alert alert--info">
          Бэкенд-роутер <code>/api/sudoku/daily</code> сейчас отвечает в режиме заглушки — после слияния бэкенд-веток здесь автоматически загрузится активная сетка 3×3 и колода из 9 карточек.
        </div>
      )}

      {error && <div className="alert alert--error">{error}</div>}

      {gameStatus === 'won' && (
        <div className="alert alert--success">
          <strong>Поздравляем! Пасьянс дня 3×3 собран!</strong> Статистика игрока и рейтинг интеллекта обновлены.
        </div>
      )}

      {gameStatus === 'deadlock' && (
        <div className="alert alert--warning">
          <strong>Тупиковая ситуация.</strong> Доступных верных ходов не осталось — нажмите «Начать заново», чтобы попробовать снова.
        </div>
      )}

      {/* Main Game Area: 3x3 Board + Deck on Right */}
      <div className="sudoku-layout">
        <section className="panel">
          <div className="panel-header">
            <h3 className="panel-title">Игровое поле 3×3</h3>
            <span className="badge badge--nearest">Собрано: {placedCount} / 9</span>
          </div>

          {loading ? (
            <div className="empty-state">
              <h3>Загрузка сетки...</h3>
              <p>Подготавливаем пасьянс дня 3×3.</p>
            </div>
          ) : !hasGrid ? (
            <div className="empty-state">
              <h3>Сетка 3×3 пока не загружена</h3>
              <p>Ожидаем данные категорий строк, столбцов и колоды от сервера.</p>
            </div>
          ) : (
            <div className="sudoku-board">
              <div className="sudoku-corner">
                <span>Строка ↓</span>
                <span>Столбец →</span>
              </div>

              {daily!.col_cats.map((colCat, colIdx) => (
                <div key={`col-${colIdx}`} className="sudoku-col-header">
                  {colCat}
                </div>
              ))}

              {daily!.row_cats.map((rowCat, rowIdx) => (
                <div key={`row-group-${rowIdx}`} style={{ display: 'contents' }}>
                  <div className="sudoku-row-header">{rowCat}</div>

                  {daily!.col_cats.map((colCat, colIdx) => {
                    const cellKey = `${rowIdx}-${colIdx}`
                    const placed = placedCards[cellKey]
                    const isWrong = wrongCellKey === cellKey
                    const canPlace = !placed && Boolean(selectedCard) && gameStatus === 'in_progress'

                    return (
                      <button
                        key={cellKey}
                        type="button"
                        className={[
                          'sudoku-cell',
                          placed ? 'sudoku-cell--filled' : '',
                          canPlace ? 'sudoku-cell--selectable' : '',
                          isWrong ? 'sudoku-cell--wrong' : '',
                        ]
                          .filter(Boolean)
                          .join(' ')}
                        disabled={Boolean(placed) || submittingMove}
                        onClick={() => void handlePlaceCard(rowIdx, colIdx)}
                        onDragOver={(e) => {
                          if (!placed && gameStatus === 'in_progress') e.preventDefault()
                        }}
                        onDrop={(e) => {
                          e.preventDefault()
                          const droppedId = Number(e.dataTransfer.getData('text/plain'))
                          const card = remainingDeck.find((c) => c.id === droppedId)
                          if (card) void handlePlaceCard(rowIdx, colIdx, card)
                        }}
                        aria-label={`Ячейка ${rowCat} × ${colCat}`}
                      >
                        {placed ? (
                          <>
                            <span className="badge badge--approved">✓ Верно</span>
                            <span className="sudoku-cell-title">{placed.title}</span>
                            <span className="badge badge--domain">{placed.it_domain}</span>
                          </>
                        ) : (
                          <span className="sudoku-cell-placeholder">
                            {selectedCard ? 'Положить сюда' : 'Пусто'}
                          </span>
                        )}
                      </button>
                    )
                  })}
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Deck on Right */}
        <aside className="panel">
          <div className="panel-header">
            <h3 className="panel-title">Колода карт</h3>
            <span className="badge badge--pending">Осталось: {remainingDeck.length}</span>
          </div>

          <p className="modal-subtitle" style={{ marginBottom: '0.85rem' }}>
            Выберите карточку и нажмите на ячейку сетки (или перетащите её мышью).
          </p>

          {remainingDeck.length === 0 ? (
            <div className="empty-state" style={{ padding: '1.5rem 1rem' }}>
              <h3>{placedCount === 9 ? 'Все карты разложены!' : 'Колода пуста'}</h3>
              <p>
                {placedCount === 9
                  ? 'Отличная работа — вы решили сегодняшний пасьянс.'
                  : 'Карточки появятся после загрузки активной сетки дня.'}
              </p>
            </div>
          ) : (
            <div className="deck-list">
              {remainingDeck.map((card) => {
                const isSelected = selectedCardId === card.id
                return (
                  <button
                    key={card.id}
                    type="button"
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.setData('text/plain', String(card.id))
                      setSelectedCardId(card.id)
                    }}
                    className={`deck-card ${isSelected ? 'deck-card--selected' : ''}`}
                    onClick={() => setSelectedCardId(isSelected ? null : card.id)}
                  >
                    <span className="deck-card-title">{card.title}</span>
                    <span className="badge badge--domain">{card.it_domain}</span>
                  </button>
                )
              })}
            </div>
          )}
        </aside>
      </div>

      {/* Bottom Move Explanation Panel */}
      <section className="panel">
        <div className="panel-header">
          <h3 className="panel-title">Объяснение хода</h3>
          {lastMove?.it_domain && <span className="badge badge--domain">{lastMove.it_domain}</span>}
        </div>

        {lastMove ? (
          <div className="stack-sm">
            <div className={`alert ${lastMove.is_correct ? 'alert--success' : 'alert--error'}`}>
              <strong>
                {lastMove.is_correct ? '✓ Верный ход' : '✕ Неверное совпадение'} — «{lastMove.cardTitle}»:
              </strong>{' '}
              {lastMove.explanation}
            </div>

            <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', alignItems: 'center' }}>
              {onNavigateToEvents && (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => onNavigateToEvents(lastMove.it_domain || activeTopic)}
                >
                  Мероприятия Омска по направлению «{lastMove.it_domain || activeTopic}» →
                </button>
              )}

              {lastMove.sourceUrl && (
                <a
                  href={lastMove.sourceUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="btn btn-secondary btn-sm"
                  style={{ textDecoration: 'none' }}
                >
                  Источник факта ↗
                </a>
              )}
            </div>
          </div>
        ) : (
          <p className="modal-subtitle">
            Сделайте первый ход — здесь появится подробное объяснение связи карточки с категориями и ссылка на профильные ИТ-мероприятия Омска.
          </p>
        )}
      </section>

      {/* Player Stats Block */}
      <section className="panel">
        <div className="panel-header">
          <div>
            <h3 className="panel-title">
              {isAuthenticated ? `Статистика аккаунта • ${user?.full_name || user?.username}` : 'Статистика аккаунта'}
            </h3>
            <p className="modal-subtitle">
              {isAuthenticated
                ? `Учётная запись: ${user?.username} — прогресс, точность и рейтинг интеллекта`
                : 'Войдите по почте, чтобы сохранять партии, точность ходов и личный рейтинг'}
            </p>
          </div>
          {!isAuthenticated && onOpenAuth && (
            <button type="button" className="btn btn-primary btn-sm" onClick={onOpenAuth}>
              Войти по почте
            </button>
          )}
          {onNavigateToEvents && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => onNavigateToEvents(activeTopic)}
            >
              Мероприятия Омска по направлению →
            </button>
          )}
        </div>

        <div className="stats-grid">
          <div className="stat-tile">
            <div className="stat-label">Рейтинг интеллекта</div>
            <div className="stat-value stat-value--accent">{stats?.intellect_rating ?? 1000}</div>
          </div>
          <div className="stat-tile">
            <div className="stat-label">Побед / Партий</div>
            <div className="stat-value">
              {stats?.wins_count ?? 0} / {stats?.games_played ?? 0}
            </div>
          </div>
          <div className="stat-tile">
            <div className="stat-label">Процент побед</div>
            <div className="stat-value">{stats?.win_rate_pct !== undefined ? `${stats.win_rate_pct}%` : '—'}</div>
          </div>
          <div className="stat-tile">
            <div className="stat-label">Точность ходов</div>
            <div className="stat-value">{stats?.accuracy_pct !== undefined ? `${stats.accuracy_pct}%` : '—'}</div>
          </div>
          <div className="stat-tile">
            <div className="stat-label">Среднее время</div>
            <div className="stat-value">{formatSeconds(stats?.avg_solve_time_sec)}</div>
          </div>
          <div className="stat-tile">
            <div className="stat-label">Лучшее время</div>
            <div className="stat-value">{formatSeconds(stats?.best_solve_time_sec)}</div>
          </div>
          <div className="stat-tile">
            <div className="stat-label">Серия дней</div>
            <div className="stat-value">{stats?.current_streak_days ?? 0}</div>
          </div>
        </div>
      </section>

      {/* Moderator: Add New Sudoku Card */}
      {role === 'moderator' && (
        <section className="panel">
          <div className="panel-header">
            <div>
              <h3 className="panel-title">Добавление новой карточки судоку 3×3 (Модератор)</h3>
              <p className="modal-subtitle">Создание образовательной карточки по ИТ-направлениям Омска</p>
            </div>
          </div>

          <form onSubmit={handleCreateCard} className="stack-md">
            <div className="form-grid-2">
              <div className="field">
                <label htmlFor="card-title">Название карточки *</label>
                <input
                  id="card-title"
                  type="text"
                  className="input"
                  placeholder="Например, PyTorch"
                  required
                  value={cardForm.title}
                  onChange={(e) => setCardForm((f) => ({ ...f, title: e.target.value }))}
                />
              </div>
              <div className="field">
                <label htmlFor="card-domain">ИТ-направление (it_domain) *</label>
                <input
                  id="card-domain"
                  type="text"
                  className="input"
                  placeholder="ИИ, Кибербезопасность, Веб-разработка, 1С..."
                  required
                  value={cardForm.it_domain}
                  onChange={(e) => setCardForm((f) => ({ ...f, it_domain: e.target.value }))}
                />
              </div>
            </div>

            <div className="form-grid-2">
              <div className="field">
                <label htmlFor="card-row-cat">Категория строки (row_cat) *</label>
                <input
                  id="card-row-cat"
                  type="text"
                  className="input"
                  placeholder="Например, ИИ"
                  required
                  value={cardForm.row_cat}
                  onChange={(e) => setCardForm((f) => ({ ...f, row_cat: e.target.value }))}
                />
              </div>
              <div className="field">
                <label htmlFor="card-col-cat">Категория столбца (col_cat) *</label>
                <input
                  id="card-col-cat"
                  type="text"
                  className="input"
                  placeholder="Например, Python"
                  required
                  value={cardForm.col_cat}
                  onChange={(e) => setCardForm((f) => ({ ...f, col_cat: e.target.value }))}
                />
              </div>
            </div>

            <div className="field">
              <label htmlFor="card-explanation">Объяснение хода *</label>
              <textarea
                id="card-explanation"
                className="textarea"
                placeholder="Почему карточка подходит на пересечении этих категорий?"
                required
                value={cardForm.explanation}
                onChange={(e) => setCardForm((f) => ({ ...f, explanation: e.target.value }))}
              />
            </div>

            <div className="field">
              <label htmlFor="card-source">Ссылка на источник (source_url)</label>
              <input
                id="card-source"
                type="url"
                className="input"
                placeholder="https://example.org"
                value={cardForm.source_url}
                onChange={(e) => setCardForm((f) => ({ ...f, source_url: e.target.value }))}
              />
            </div>

            {cardNotice && (
              <div className={`alert ${cardNotice.type === 'success' ? 'alert--success' : 'alert--error'}`}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
                  <span>{cardNotice.text}</span>
                  {cardNotice.createdCardId && (
                    <button
                      type="button"
                      className="btn btn-success btn-sm"
                      disabled={approvingCard}
                      onClick={() => void handleApproveCard(cardNotice.createdCardId!)}
                    >
                      {approvingCard ? 'Одобрение...' : 'Одобрить карточку'}
                    </button>
                  )}
                </div>
              </div>
            )}

            <div>
              <button type="submit" className="btn btn-primary" disabled={creatingCard}>
                {creatingCard ? 'Добавление...' : 'Добавить карточку'}
              </button>
            </div>
          </form>
        </section>
      )}
    </div>
  )
}
