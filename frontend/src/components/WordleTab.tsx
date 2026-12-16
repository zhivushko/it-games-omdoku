import { useCallback, useEffect, useState } from 'react'
import { api } from '../api/client'
import type { LetterStatus, WordleCheckResponse, WordlePuzzleItem } from '../types/api'

const RU_KEYBOARD_ROWS = [
  ['Й', 'Ц', 'У', 'К', 'Е', 'Н', 'Г', 'Ш', 'Щ', 'З', 'Х', 'Ъ'],
  ['Ф', 'Ы', 'В', 'А', 'П', 'Р', 'О', 'Л', 'Д', 'Ж', 'Э'],
  ['ENTER', 'Я', 'Ч', 'С', 'М', 'И', 'Т', 'Ь', 'Б', 'Ю', 'BACK'],
]

const STATUS_PRIORITY: Record<LetterStatus, number> = {
  absent: 1,
  present: 2,
  correct: 3,
}

interface GuessRow {
  letters: string[]
  statuses: LetterStatus[]
}

export function WordleTab() {
  const [puzzles, setPuzzles] = useState<WordlePuzzleItem[]>([])
  const [activeIdx, setActiveIdx] = useState(0)
  const [rows, setRows] = useState<GuessRow[]>([])
  const [currentGuess, setCurrentGuess] = useState('')
  const [keyStatuses, setKeyStatuses] = useState<Record<string, LetterStatus>>({})
  const [resultInfo, setResultInfo] = useState<WordleCheckResponse | null>(null)
  const [showHint, setShowHint] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [startedAtMs, setStartedAtMs] = useState<number>(Date.now())

  const currentPuzzle = puzzles[activeIdx] ?? null
  const isFinished = Boolean(resultInfo?.is_finished)

  useEffect(() => {
    setLoading(true)
    api
      .getWordleList()
      .then((res) => setPuzzles(res.items))
      .catch((err) => setError(err instanceof Error ? err.message : 'Не удалось загрузить Wordle'))
      .finally(() => setLoading(false))
  }, [])

  const resetForIndex = useCallback((idx: number) => {
    setActiveIdx(idx)
    setRows([])
    setCurrentGuess('')
    setKeyStatuses({})
    setResultInfo(null)
    setShowHint(false)
    setError(null)
    setStartedAtMs(Date.now())
  }, [])

  const handleSubmitGuess = useCallback(async () => {
    if (!currentPuzzle || isFinished || submitting) return
    if (currentGuess.length !== 5) {
      setError('Введите ровно 5 русских букв')
      return
    }
    setSubmitting(true)
    setError(null)
    try {
      const elapsed = Math.max(1, Math.round((Date.now() - startedAtMs) / 1000))
      const res = await api.checkWordleGuess(currentPuzzle.id, currentGuess, rows.length + 1, elapsed)
      const nextRows = [...rows, { letters: res.guess.split(''), statuses: res.statuses }]
      setRows(nextRows)
      setCurrentGuess('')

      setKeyStatuses((prev) => {
        const updated = { ...prev }
        res.guess.split('').forEach((ch, i) => {
          const st = res.statuses[i]
          if (!updated[ch] || STATUS_PRIORITY[st] > STATUS_PRIORITY[updated[ch]]) {
            updated[ch] = st
          }
        })
        return updated
      })

      if (res.is_finished) {
        setResultInfo(res)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка проверки слова')
    } finally {
      setSubmitting(false)
    }
  }, [currentGuess, currentPuzzle, isFinished, rows, startedAtMs, submitting])

  const handleKeyPress = useCallback(
    (key: string) => {
      if (isFinished || submitting) return
      setError(null)
      if (key === 'BACK' || key === 'Backspace') {
        setCurrentGuess((prev) => prev.slice(0, -1))
        return
      }
      if (key === 'ENTER' || key === 'Enter') {
        void handleSubmitGuess()
        return
      }
      const upper = key.toUpperCase().replace('Ё', 'Е')
      if (/^[А-Я]$/.test(upper) && currentGuess.length < 5) {
        setCurrentGuess((prev) => prev + upper)
      }
    },
    [currentGuess.length, handleSubmitGuess, isFinished, submitting],
  )

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return
      const target = e.target as HTMLElement | null
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return
      if (e.key === 'Enter' || e.key === 'Backspace' || /^[а-яА-ЯёЁ]$/.test(e.key)) {
        e.preventDefault()
        handleKeyPress(e.key)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [handleKeyPress])

  const handleNextWord = () => {
    if (puzzles.length === 0) return
    resetForIndex((activeIdx + 1) % puzzles.length)
  }

  return (
    <div className="stack-lg">
      <div className="page-header-row">
        <div>
          <h2 className="page-title">Wordle: «ИТ-слово»</h2>
          <p className="page-subtitle">
            Угадайте 5-буквенный ИТ-термин за 6 попыток. Используйте экранную или физическую клавиатуру (русская раскладка).
          </p>
        </div>
        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowHint((v) => !v)}>
            {showHint ? 'Скрыть подсказку' : 'Подсказка'}
          </button>
          <button type="button" className="btn btn-primary btn-sm" onClick={handleNextWord}>
            Следующее слово →
          </button>
        </div>
      </div>

      {puzzles.length > 0 && (
        <div className="variant-bar">
          {puzzles.map((p, idx) => (
            <button
              key={p.id}
              type="button"
              className={`chip-btn ${idx === activeIdx ? 'chip-btn--active' : ''}`}
              onClick={() => resetForIndex(idx)}
            >
              Слово #{idx + 1}
            </button>
          ))}
        </div>
      )}

      {showHint && currentPuzzle && <div className="alert">💡 Подсказка: {currentPuzzle.hint}</div>}
      {error && <div className="alert alert--error">{error}</div>}

      {loading ? (
        <div className="panel empty-state">Загрузка слов...</div>
      ) : (
        <section className="panel wordle-panel">
          <div className="wordle-board">
            {Array.from({ length: 6 }).map((_, rowIdx) => {
              const submitted = rows[rowIdx]
              const isCurrent = rowIdx === rows.length && !isFinished
              return (
                <div key={rowIdx} className="wordle-row">
                  {Array.from({ length: 5 }).map((__, colIdx) => {
                    const letter = submitted
                      ? submitted.letters[colIdx]
                      : isCurrent
                        ? currentGuess[colIdx] ?? ''
                        : ''
                    const statusClass = submitted ? `wordle-tile--${submitted.statuses[colIdx]}` : ''
                    return (
                      <div
                        key={colIdx}
                        className={`wordle-tile ${statusClass} ${letter && !submitted ? 'wordle-tile--filled' : ''}`}
                      >
                        {letter}
                      </div>
                    )
                  })}
                </div>
              )
            })}
          </div>

          {resultInfo && (
            <div className={`alert ${resultInfo.is_win ? 'alert--success' : 'alert--warn'}`} style={{ marginTop: '1rem' }}>
              <div>
                <strong>
                  {resultInfo.is_win ? `🎉 Победа! Слово: ${resultInfo.word}` : `Попытки закончились. Загаданное слово: ${resultInfo.word}`}
                </strong>
              </div>
              {resultInfo.explanation && <p style={{ margin: '0.4rem 0 0' }}>{resultInfo.explanation}</p>}
              {resultInfo.omsk_fact && (
                <p style={{ margin: '0.4rem 0 0', opacity: 0.9 }}>
                  <strong>Факт Омска:</strong> {resultInfo.omsk_fact}
                </p>
              )}
              <div style={{ marginTop: '0.75rem' }}>
                <button type="button" className="btn btn-primary btn-sm" onClick={handleNextWord}>
                  Следующее ИТ-слово →
                </button>
              </div>
            </div>
          )}

          <div className="wordle-keyboard" aria-label="Русская клавиатура">
            {RU_KEYBOARD_ROWS.map((row, idx) => (
              <div key={idx} className="wordle-kb-row">
                {row.map((key) => {
                  const st = keyStatuses[key]
                  const label = key === 'ENTER' ? 'Ввод' : key === 'BACK' ? '⌫' : key
                  return (
                    <button
                      key={key}
                      type="button"
                      className={`wordle-key ${st ? `wordle-key--${st}` : ''} ${key === 'ENTER' || key === 'BACK' ? 'wordle-key--wide' : ''}`}
                      onClick={() => handleKeyPress(key)}
                      disabled={isFinished || submitting}
                    >
                      {label}
                    </button>
                  )
                })}
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
