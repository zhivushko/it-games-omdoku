import { useEffect, useState, type FormEvent } from 'react'
import { api } from '../api/client'
import { useAuth } from '../context/AuthContext'

interface AuthModalProps {
  isOpen: boolean
  onClose: () => void
}

const DEMO_ACCOUNTS = [
  { label: 'Администратор', username: 'admin', password: 'admin123' },
  { label: 'Модератор', username: 'moderator', password: 'mod123' },
]

export function AuthModal({ isOpen, onClose }: AuthModalProps) {
  const { login, verifyEmailLogin } = useAuth()
  const [mode, setMode] = useState<'email' | 'password'>('email')

  // Email OTP state
  const [email, setEmail] = useState('')
  const [fullName, setFullName] = useState('')
  const [code, setCode] = useState('')
  const [codeSent, setCodeSent] = useState(false)
  const [deliveryHint, setDeliveryHint] = useState<string | null>(null)

  // Password login state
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

  const handleRequestCode = async (e: FormEvent) => {
    e.preventDefault()
    if (!email.trim()) {
      setError('Введите адрес электронной почты')
      return
    }
    setLoading(true)
    setError(null)
    setDeliveryHint(null)
    try {
      const res = await api.requestEmailCode({ email: email.trim(), full_name: fullName.trim() })
      setCodeSent(true)
      if (res.delivery === 'dev_fallback' && res.dev_code) {
        const reason = res.reason ? ` (${res.reason})` : ''
        setDeliveryHint(`Резервный режим${reason}: код ${res.dev_code}`)
      } else {
        setDeliveryHint(`Код отправлен на ${res.email} через Яндекс Почту`)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось отправить код')
    } finally {
      setLoading(false)
    }
  }

  const handleVerifyCode = async (e: FormEvent) => {
    e.preventDefault()
    if (code.trim().length !== 6) {
      setError('Введите 6-значный код из письма')
      return
    }
    setLoading(true)
    setError(null)
    try {
      await verifyEmailLogin(email, code)
      setEmail('')
      setFullName('')
      setCode('')
      setCodeSent(false)
      setDeliveryHint(null)
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Неверный код подтверждения')
    } finally {
      setLoading(false)
    }
  }

  const handlePasswordSubmit = async (e: FormEvent) => {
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
              Вход в «Омскодоку»
            </h2>
            <p className="modal-subtitle">
              {mode === 'email'
                ? 'Одноразовый код на почту через Яндекс Почту MCP'
                : 'Служебный вход по логину и паролю'}
            </p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Закрыть">
            ✕
          </button>
        </div>

        <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1rem' }}>
          <button
            type="button"
            className={`btn btn-sm ${mode === 'email' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => {
              setMode('email')
              setError(null)
            }}
          >
            По почте (код)
          </button>
          <button
            type="button"
            className={`btn btn-sm ${mode === 'password' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => {
              setMode('password')
              setError(null)
            }}
          >
            По паролю
          </button>
        </div>

        {mode === 'email' ? (
          !codeSent ? (
            <form onSubmit={handleRequestCode} className="stack-md">
              <div className="field">
                <label htmlFor="auth-email">Электронная почта</label>
                <input
                  id="auth-email"
                  type="email"
                  className="input"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@yandex.ru"
                  autoComplete="email"
                  autoFocus
                />
              </div>

              <div className="field">
                <label htmlFor="auth-fullname">Имя в профиле (необязательно)</label>
                <input
                  id="auth-fullname"
                  type="text"
                  className="input"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Например, Павел"
                />
              </div>

              {error && <div className="alert alert--error">{error}</div>}

              <div className="modal-actions">
                <button type="button" className="btn btn-secondary" onClick={onClose}>
                  Отмена
                </button>
                <button type="submit" className="btn btn-primary" disabled={loading}>
                  {loading ? 'Отправка...' : 'Отправить код'}
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleVerifyCode} className="stack-md">
              {deliveryHint && <div className="alert">{deliveryHint}</div>}

              <div className="field">
                <label htmlFor="auth-code">6-значный код из письма</label>
                <input
                  id="auth-code"
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  className="input"
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
                  placeholder="123456"
                  autoFocus
                />
              </div>

              {error && <div className="alert alert--error">{error}</div>}

              <div className="modal-actions">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => {
                    setCodeSent(false)
                    setCode('')
                    setError(null)
                  }}
                >
                  Изменить почту
                </button>
                <button type="submit" className="btn btn-primary" disabled={loading}>
                  {loading ? 'Проверка...' : 'Войти'}
                </button>
              </div>
            </form>
          )
        ) : (
          <>
            <form onSubmit={handlePasswordSubmit} className="stack-md">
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
              <p className="demo-accounts-title">Служебные учётные записи:</p>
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
          </>
        )}
      </div>
    </div>
  )
}
