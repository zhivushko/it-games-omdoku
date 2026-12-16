import { useEffect, useState, type FormEvent } from 'react'
import { useAuth } from '../context/AuthContext'

interface AuthModalProps {
  isOpen: boolean
  onClose: () => void
}

const DEMO_ACCOUNTS = [
  { label: 'Администратор', username: 'admin', password: 'admin123' },
  { label: 'Модератор', username: 'moderator', password: 'mod123' },
  { label: 'Партнёр', username: 'partner', password: 'part123' },
]

export function AuthModal({ isOpen, onClose }: AuthModalProps) {
  const { login } = useAuth()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!isOpen) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, onClose])

  if (!isOpen) return null

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!username.trim() || !password) {
      setError('Введите логин и пароль')
      return
    }
    setLoading(true)
    setError(null)
    try {
      await login(username, password)
      setUsername('')
      setPassword('')
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка входа')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-labelledby="auth-modal-title">
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h2 id="auth-modal-title" className="modal-title">
              Вход в систему
            </h2>
            <p className="modal-subtitle">Авторизация для партнёров, модераторов и администраторов</p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Закрыть">
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className="stack-md">
          <div className="field">
            <label htmlFor="login-username">Логин</label>
            <input
              id="login-username"
              type="text"
              className="input"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Например, moderator"
              autoComplete="username"
              autoFocus
            />
          </div>

          <div className="field">
            <label htmlFor="login-password">Пароль</label>
            <input
              id="login-password"
              type="password"
              className="input"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Введите пароль"
              autoComplete="current-password"
            />
          </div>

          {error && <div className="alert alert--error">{error}</div>}

          <div className="modal-actions">
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Отмена
            </button>
            <button type="submit" className="btn btn-primary" disabled={loading}>
              {loading ? 'Вход...' : 'Войти'}
            </button>
          </div>
        </form>

        <div className="demo-accounts">
          <p className="demo-accounts-title">Тестовые учётные записи (быстрое заполнение):</p>
          <div className="demo-accounts-list">
            {DEMO_ACCOUNTS.map((acc) => (
              <button
                key={acc.username}
                type="button"
                className="chip-btn"
                onClick={() => {
                  setUsername(acc.username)
                  setPassword(acc.password)
                  setError(null)
                }}
              >
                {acc.label} ({acc.username})
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
