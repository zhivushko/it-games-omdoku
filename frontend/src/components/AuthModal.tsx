import { useEffect, useState, type FormEvent } from 'react'
import { api } from '../api/client'
import { useAuth } from '../context/AuthContext'

interface AuthModalProps {
  isOpen: boolean
  onClose: () => void
}

export function AuthModal({ isOpen, onClose }: AuthModalProps) {
  const { verifyEmailLogin } = useAuth()
  const [email, setEmail] = useState('')
  const [fullName, setFullName] = useState('')
  const [code, setCode] = useState('')
  const [codeSent, setCodeSent] = useState(false)
  const [deliveryHint, setDeliveryHint] = useState<string | null>(null)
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
        setDeliveryHint(`Код отправлен на ${res.email}`)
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

  return (
    <div className="modal-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-labelledby="auth-modal-title">
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h2 id="auth-modal-title" className="modal-title">
              Вход в «ОмДоку»
            </h2>
            <p className="modal-subtitle">Одноразовый код на почту для сохранения личной статистики</p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Закрыть">
            ✕
          </button>
        </div>

        {!codeSent ? (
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
        )}
      </div>
    </div>
  )
}
