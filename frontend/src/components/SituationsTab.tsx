import { useCallback, useEffect, useMemo, useState } from 'react'
import { api } from '../api/client'
import type { SituationCard, SituationCaseItem, SituationCheckResponse } from '../types/api'
import { DomainIcon } from './DomainIcon'

export function SituationsTab() {
  const [cases, setCases] = useState<SituationCaseItem[]>([])
  const [activeIdx, setActiveIdx] = useState(0)
  const [assignments, setAssignments] = useState<Record<string, string>>({})
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null)
  const [pickerSlotId, setPickerSlotId] = useState<string | null>(null)
  const [result, setResult] = useState<SituationCheckResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [checking, setChecking] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [startedAtMs, setStartedAtMs] = useState<number>(Date.now())

  const currentCase = cases[activeIdx] ?? null

  useEffect(() => {
    setLoading(true)
    api
      .getSituations()
      .then((res) => setCases(res.items))
      .catch((err) => setError(err instanceof Error ? err.message : 'Не удалось загрузить ситуации'))
      .finally(() => setLoading(false))
  }, [])

  const selectCase = useCallback((idx: number) => {
    setActiveIdx(idx)
    setAssignments({})
    setSelectedCardId(null)
    setResult(null)
    setError(null)
    setStartedAtMs(Date.now())
  }, [])

  const cardsById = useMemo(() => {
    const map: Record<string, SituationCard> = {}
    currentCase?.cards.forEach((c) => {
      map[c.id] = c
    })
    return map
  }, [currentCase])

  const usedCardIds = useMemo(() => new Set(Object.values(assignments)), [assignments])
  const availableCards = useMemo(
    () => (currentCase?.cards ?? []).filter((c) => !usedCardIds.has(c.id)),
    [currentCase, usedCardIds],
  )

  const placeCardInSlot = (slotId: string, cardId: string) => {
    setResult(null)
    setAssignments((prev) => {
      const next = { ...prev }
      Object.keys(next).forEach((k) => {
        if (next[k] === cardId) delete next[k]
      })
      next[slotId] = cardId
      return next
    })
    setSelectedCardId(null)
  }

  const removeCardFromSlot = (slotId: string) => {
    setResult(null)
    setAssignments((prev) => {
      const next = { ...prev }
      delete next[slotId]
      return next
    })
  }

  const handleCheck = async () => {
    if (!currentCase) return
    setChecking(true)
    setError(null)
    try {
      const elapsed = Math.max(1, Math.round((Date.now() - startedAtMs) / 1000))
      const res = await api.checkSituation(currentCase.id, assignments, elapsed)
      setResult(res)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка проверки решения')
    } finally {
      setChecking(false)
    }
  }

  const allSlotsFilled = Boolean(
    currentCase && currentCase.slots.every((s) => Boolean(assignments[s.id])),
  )

  return (
    <div className="stack-lg">
      <div className="page-header-row">
        <div>
          <h2 className="page-title">Ситуации: реальные ИТ-кейсы</h2>
          <p className="page-subtitle">
            Разберите инцидент из практики омских ИТ-команд: расставьте верные карточки по слотам, отсеяв отвлекающие варианты.
          </p>
        </div>
        {cases.length > 0 && (
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => selectCase((activeIdx + 1) % cases.length)}
          >
            Следующая ситуация →
          </button>
        )}
      </div>

      {cases.length > 0 && (
        <div className="variant-bar">
          {cases.map((item, idx) => (
            <button
              key={item.id}
              type="button"
              className={`chip-btn ${idx === activeIdx ? 'chip-btn--active' : ''}`}
              onClick={() => selectCase(idx)}
            >
              Кейс #{idx + 1}
            </button>
          ))}
        </div>
      )}

      {error && <div className="alert alert--error">{error}</div>}

      {loading || !currentCase ? (
        <div className="panel empty-state">Загрузка ситуаций...</div>
      ) : (
        <>
          <section className="panel situation-context-card">
            <span className="pill-counter" style={{ marginBottom: '0.5rem', display: 'inline-block' }}>
              Ситуация #{activeIdx + 1} из {cases.length}
            </span>
            <h3 className="panel-title" style={{ fontSize: '1.25rem', marginBottom: '0.5rem' }}>
              {currentCase.title}
            </h3>
            <p style={{ margin: 0, color: 'var(--text-muted)' }}>{currentCase.context}</p>
          </section>

          <div className="sudoku-layout">
            {/* Slots */}
            <section className="panel">
              <div className="panel-header">
                <h3 className="panel-title">План решения (4 слота)</h3>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    setAssignments({})
                    setResult(null)
                  }}
                >
                  Очистить
                </button>
              </div>

              <div className="situation-slots">
                {currentCase.slots.map((slot) => {
                  const chosenId = assignments[slot.id]
                  const chosenCard = chosenId ? cardsById[chosenId] : null
                  const slotCheck = result?.slot_results?.[slot.id]

                  return (
                    <div
                      key={slot.id}
                      className={`situation-slot ${
                        slotCheck
                          ? slotCheck.is_correct
                            ? 'situation-slot--ok'
                            : 'situation-slot--err'
                          : selectedCardId
                            ? 'situation-slot--ready'
                            : ''
                      }`}
                      onClick={() => {
                        if (selectedCardId) {
                          placeCardInSlot(slot.id, selectedCardId)
                        } else if (chosenCard) {
                          removeCardFromSlot(slot.id)
                        } else {
                          setPickerSlotId(slot.id)
                        }
                      }}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={(e) => {
                        e.preventDefault()
                        const cardId = e.dataTransfer.getData('text/plain')
                        if (cardId && cardsById[cardId]) {
                          placeCardInSlot(slot.id, cardId)
                        }
                      }}
                    >
                      <div className="situation-slot-label">{slot.label}</div>
                      {chosenCard ? (
                        <div className="situation-slot-value">
                          <span>{chosenCard.text}</span>
                          <span className="situation-slot-remove" title="Убрать карточку">
                            ✕
                          </span>
                        </div>
                      ) : (
                        <div className="situation-slot-placeholder">
                          {selectedCardId ? '+ Поместить выбранную карточку' : '+ Нажмите, чтобы выбрать из списка'}
                        </div>
                      )}
                      {slotCheck && !slotCheck.is_correct && (
                        <div className="situation-slot-hint">Верно: {slotCheck.expected_text}</div>
                      )}
                    </div>
                  )
                })}
              </div>

              <div style={{ marginTop: '1.25rem', display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={!allSlotsFilled || checking}
                  onClick={() => void handleCheck()}
                >
                  {checking ? 'Проверка...' : 'Проверить решение'}
                </button>
                {result && (
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => selectCase((activeIdx + 1) % cases.length)}
                  >
                    Перейти к следующей ситуации →
                  </button>
                )}
              </div>

              {result && (
                <div
                  className={`alert ${result.is_all_correct ? 'alert--success' : 'alert--warn'}`}
                  style={{ marginTop: '1rem' }}
                >
                  <strong>
                    {result.is_all_correct
                      ? `🎉 Безупречно! ${result.score} из ${result.total} верно.`
                      : `Результат: ${result.score} из ${result.total} верно.`}
                  </strong>
                  <p style={{ margin: '0.4rem 0 0' }}>{result.explanation}</p>
                </div>
              )}
            </section>

            {/* Cards Deck */}
            <aside className="panel">
              <div className="panel-header">
                <h3 className="panel-title">Колода карточек</h3>
                <span className="pill-counter pill-counter--amber">Доступно: {availableCards.length}</span>
              </div>
              <p className="modal-subtitle" style={{ marginBottom: '0.75rem' }}>
                Среди 7 карточек есть 3 лишние. Выберите нужную и кликните по слоту (или перетащите).
              </p>

              <div className="deck-list">
                {availableCards.map((card, idx) => (
                  <button
                    key={card.id}
                    type="button"
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.setData('text/plain', card.id)
                      setSelectedCardId(card.id)
                    }}
                    className={`deck-card deck-card-enter ${selectedCardId === card.id ? 'deck-card--selected' : ''}`}
                    style={{ animationDelay: `${idx * 35}ms` }}
                    onClick={() => setSelectedCardId(selectedCardId === card.id ? null : card.id)}
                  >
                    <div className="deck-card-row">
                      <span className="card-icon-badge">
                        <DomainIcon domain={card.text} size={16} />
                      </span>
                      <div className="deck-card-title">{card.text}</div>
                    </div>
                  </button>
                ))}
              </div>
            </aside>
          </div>

          {pickerSlotId && (
            <div
              className="modal-backdrop modal-backdrop--sheet"
              onClick={() => setPickerSlotId(null)}
              role="dialog"
              aria-modal="true"
              aria-label="Выбор карточки для слота"
            >
              <div className="modal-card picker-sheet-card" onClick={(e) => e.stopPropagation()}>
                <div className="modal-header">
                  <div>
                    <span className="pill-counter" style={{ marginBottom: '0.4rem', display: 'inline-block' }}>
                      Выберите карточку
                    </span>
                    <h3 className="modal-title" style={{ fontSize: '1.05rem' }}>
                      {currentCase.slots.find((s) => s.id === pickerSlotId)?.label ?? 'Слот решения'}
                    </h3>
                  </div>
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() => setPickerSlotId(null)}
                    aria-label="Закрыть"
                  >
                    ✕
                  </button>
                </div>

                {availableCards.length === 0 ? (
                  <div className="empty-state">Свободных карточек не осталось</div>
                ) : (
                  <div className="picker-list">
                    {availableCards.map((card) => (
                      <button
                        key={card.id}
                        type="button"
                        className="deck-card picker-list-item"
                        onClick={() => {
                          placeCardInSlot(pickerSlotId, card.id)
                          setPickerSlotId(null)
                        }}
                      >
                        <div className="deck-card-row">
                          <span className="card-icon-badge">
                            <DomainIcon domain={card.text} size={16} />
                          </span>
                          <div className="deck-card-title">{card.text}</div>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  )
}
