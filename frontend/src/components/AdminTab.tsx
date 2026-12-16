import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { api } from '../api/client'
import { ROLE_LABELS, useAuth } from '../context/AuthContext'
import type { CreateUserRequest, RatingWeights, User } from '../types/api'

const DEFAULT_WEIGHTS: RatingWeights = {
  w_total_events: 0.2,
  w_last_year_events: 0.25,
  w_total_days: 0.15,
  w_last_year_days: 0.2,
  w_unique_audiences: 0.2,
}

const WEIGHT_FIELDS: { key: keyof RatingWeights; code: string; label: string }[] = [
  { key: 'w_total_events', code: 'w1', label: 'Общее количество мероприятий (total_events)' },
  { key: 'w_last_year_events', code: 'w2', label: 'Мероприятий за последний год (last_year_events)' },
  { key: 'w_total_days', code: 'w3', label: 'Общее количество дней (total_days)' },
  { key: 'w_last_year_days', code: 'w4', label: 'Дней мероприятий за последний год (last_year_days)' },
  { key: 'w_unique_audiences', code: 'w5', label: 'Уникальных целевых аудиторий (unique_audiences)' },
]

export function AdminTab() {
  const { role } = useAuth()

  // Users state
  const [users, setUsers] = useState<User[]>([])
  const [loadingUsers, setLoadingUsers] = useState(true)
  const [userForm, setUserForm] = useState<CreateUserRequest>({
    username: '',
    password: '',
    full_name: '',
    role: 'partner',
  })
  const [creatingUser, setCreatingUser] = useState(false)
  const [userNotice, setUserNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  // CSV sync state
  const [syncingCsv, setSyncingCsv] = useState(false)
  const [syncNotice, setSyncNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  // Rating weights state
  const [weights, setWeights] = useState<RatingWeights>(DEFAULT_WEIGHTS)
  const [loadingWeights, setLoadingWeights] = useState(true)
  const [savingWeights, setSavingWeights] = useState(false)
  const [weightsNotice, setWeightsNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  const loadUsers = useCallback(async () => {
    setLoadingUsers(true)
    try {
      const data = await api.getUsers()
      setUsers(Array.isArray(data.items) ? data.items : [])
    } catch {
      // Non-fatal
    } finally {
      setLoadingUsers(false)
    }
  }, [])

  const loadWeights = useCallback(async () => {
    setLoadingWeights(true)
    try {
      const data = await api.getRatingWeights()
      if (data.weights) {
        setWeights(data.weights)
      }
    } catch {
      // Keep defaults
    } finally {
      setLoadingWeights(false)
    }
  }, [])

  useEffect(() => {
    if (role !== 'admin') return
    void Promise.all([loadUsers(), loadWeights()])
  }, [role, loadUsers, loadWeights])

  if (role !== 'admin') {
    return (
      <div className="alert alert--error">
        Доступ к панели администратора разрешён только пользователям с ролью <strong>Администратор</strong>.
      </div>
    )
  }

  const handleCreateUser = async (e: FormEvent) => {
    e.preventDefault()
    if (!userForm.username.trim() || !userForm.password) {
      setUserNotice({ type: 'error', text: 'Укажите логин и пароль нового пользователя.' })
      return
    }
    setCreatingUser(true)
    setUserNotice(null)
    try {
      const created = await api.createUser({
        ...userForm,
        username: userForm.username.trim(),
        full_name: userForm.full_name.trim() || userForm.username.trim(),
      })
      if (created.status === 'stub') {
        setUserNotice({ type: 'error', text: 'Эндпоинт создания пользователей пока в режиме заглушки.' })
      } else {
        setUserNotice({
          type: 'success',
          text: `Пользователь «${userForm.username}» (${ROLE_LABELS[userForm.role]}) успешно создан.`,
        })
        setUserForm({ username: '', password: '', full_name: '', role: 'partner' })
        void loadUsers()
      }
    } catch (err) {
      setUserNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Не удалось создать пользователя',
      })
    } finally {
      setCreatingUser(false)
    }
  }

  const handleSyncCompanies = async () => {
    setSyncingCsv(true)
    setSyncNotice(null)
    try {
      const res = await api.syncCompanies()
      if (res.status === 'stub') {
        setSyncNotice({ type: 'error', text: 'Эндпоинт синхронизации реестра пока в режиме заглушки.' })
      } else {
        const count = res.synced_count ?? res.total
        setSyncNotice({
          type: 'success',
          text:
            count !== undefined
              ? `Реестр аккредитованных ИТ-компаний успешно обновлён из CSV (обработано записей: ${count}).`
              : 'Реестр аккредитованных ИТ-компаний успешно обновлён из data/Приложение 2.csv.',
        })
      }
    } catch (err) {
      setSyncNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Ошибка обновления реестра компаний',
      })
    } finally {
      setSyncingCsv(false)
    }
  }

  const handleWeightChange = (key: keyof RatingWeights, raw: string) => {
    const parsed = Number.parseFloat(raw)
    setWeights((prev) => ({
      ...prev,
      [key]: Number.isNaN(parsed) ? 0 : parsed,
    }))
  }

  const handleSaveWeights = async (e: FormEvent) => {
    e.preventDefault()
    setSavingWeights(true)
    setWeightsNotice(null)
    try {
      const res = await api.updateRatingWeights(weights)
      if (res.status === 'stub') {
        setWeightsNotice({ type: 'error', text: 'Эндпоинт сохранения весов пока в режиме заглушки.' })
      } else {
        if (res.weights) setWeights(res.weights)
        setWeightsNotice({
          type: 'success',
          text: 'Весовые коэффициенты w1..w5 сохранены, рейтинг ТОП-10 компаний пересчитан.',
        })
      }
    } catch (err) {
      setWeightsNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Не удалось сохранить весовые коэффициенты',
      })
    } finally {
      setSavingWeights(false)
    }
  }

  const weightsSum = Object.values(weights).reduce((acc, v) => acc + (Number.isFinite(v) ? v : 0), 0)

  return (
    <div className="stack-lg">
      <div className="section-header">
        <div>
          <h2 className="section-title">Панель Администратора</h2>
          <p className="section-subtitle">
            Управление учётными записями, актуализация реестра аккредитованных ИТ-компаний и настройка формулы рейтинга.
          </p>
        </div>
      </div>

      <div className="admin-grid">
        {/* Create User Form */}
        <section className="panel">
          <div className="panel-header">
            <h3 className="panel-title">Создание нового пользователя</h3>
          </div>

          <form onSubmit={handleCreateUser} className="stack-md">
            <div className="form-grid-2">
              <div className="field">
                <label htmlFor="admin-user-login">Логин *</label>
                <input
                  id="admin-user-login"
                  type="text"
                  className="input"
                  required
                  placeholder="partner2"
                  value={userForm.username}
                  onChange={(e) => setUserForm((f) => ({ ...f, username: e.target.value }))}
                />
              </div>

              <div className="field">
                <label htmlFor="admin-user-pass">Пароль *</label>
                <input
                  id="admin-user-pass"
                  type="password"
                  className="input"
                  required
                  placeholder="Минимум 6 символов"
                  value={userForm.password}
                  onChange={(e) => setUserForm((f) => ({ ...f, password: e.target.value }))}
                />
              </div>
            </div>

            <div className="form-grid-2">
              <div className="field">
                <label htmlFor="admin-user-name">ФИО / Название организации</label>
                <input
                  id="admin-user-name"
                  type="text"
                  className="input"
                  placeholder="ООО «ОмскИТ»"
                  value={userForm.full_name}
                  onChange={(e) => setUserForm((f) => ({ ...f, full_name: e.target.value }))}
                />
              </div>

              <div className="field">
                <label htmlFor="admin-user-role">Роль *</label>
                <select
                  id="admin-user-role"
                  className="select"
                  value={userForm.role}
                  onChange={(e) =>
                    setUserForm((f) => ({
                      ...f,
                      role: e.target.value as CreateUserRequest['role'],
                    }))
                  }
                >
                  <option value="partner">Партнёр (partner)</option>
                  <option value="moderator">Модератор (moderator)</option>
                  <option value="admin">Администратор (admin)</option>
                </select>
              </div>
            </div>

            {userNotice && (
              <div className={`alert ${userNotice.type === 'success' ? 'alert--success' : 'alert--error'}`}>
                {userNotice.text}
              </div>
            )}

            <div>
              <button type="submit" className="btn btn-primary" disabled={creatingUser}>
                {creatingUser ? 'Создание...' : 'Создать пользователя'}
              </button>
            </div>
          </form>

          {/* Users Table */}
          <div style={{ marginTop: '1.5rem' }}>
            <div className="panel-header">
              <h4 className="panel-title" style={{ fontSize: '0.96rem' }}>
                Зарегистрированные пользователи ({users.length})
              </h4>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => void loadUsers()} disabled={loadingUsers}>
                Обновить
              </button>
            </div>

            {users.length === 0 ? (
              <p className="modal-subtitle">Список пользователей пока пуст.</p>
            ) : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>ID</th>
                      <th>Логин</th>
                      <th>Имя / Организация</th>
                      <th>Роль</th>
                    </tr>
                  </thead>
                  <tbody>
                    {users.map((u) => (
                      <tr key={u.id}>
                        <td>{u.id}</td>
                        <td>
                          <strong>{u.username}</strong>
                        </td>
                        <td>{u.full_name || '—'}</td>
                        <td>
                          <span className={`role-pill role-pill--${u.role}`}>{ROLE_LABELS[u.role] ?? u.role}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>

        {/* Right Column: Rating Weights + CSV Sync */}
        <div className="stack-lg">
          <section className="panel">
            <div className="panel-header">
              <div>
                <h3 className="panel-title">Настройка весовых коэффициентов рейтинга (w1..w5)</h3>
                <p className="modal-subtitle">
                  Изменение коэффициентов немедленно пересчитывает интегральный рейтинг ТОП-10 компаний.
                </p>
              </div>
            </div>

            <form onSubmit={handleSaveWeights} className="stack-md">
              {WEIGHT_FIELDS.map((field) => (
                <div key={field.key} className="weight-row">
                  <label htmlFor={`weight-${field.key}`} style={{ fontSize: '0.88rem', color: 'var(--text-muted)' }}>
                    <strong>{field.code}:</strong> {field.label}
                  </label>
                  <input
                    id={`weight-${field.key}`}
                    type="number"
                    step="0.05"
                    min="0"
                    max="10"
                    className="input"
                    disabled={loadingWeights}
                    value={weights[field.key]}
                    onChange={(e) => handleWeightChange(field.key, e.target.value)}
                  />
                </div>
              ))}

              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  paddingTop: '0.5rem',
                  borderTop: '1px solid var(--border)',
                  fontSize: '0.88rem',
                }}
              >
                <span style={{ color: 'var(--text-muted)' }}>Сумма коэффициентов:</span>
                <strong>{weightsSum.toFixed(2)}</strong>
              </div>

              {weightsNotice && (
                <div className={`alert ${weightsNotice.type === 'success' ? 'alert--success' : 'alert--error'}`}>
                  {weightsNotice.text}
                </div>
              )}

              <div>
                <button type="submit" className="btn btn-primary" disabled={savingWeights || loadingWeights}>
                  {savingWeights ? 'Сохранение...' : 'Сохранить веса и пересчитать рейтинг'}
                </button>
              </div>
            </form>
          </section>

          <section className="panel">
            <div className="panel-header">
              <div>
                <h3 className="panel-title">Актуализация реестра компаний из CSV</h3>
                <p className="modal-subtitle">
                  Синхронизация аккредитованных ИТ-компаний Омской области из файла <code>data/Приложение 2.csv</code> без дубликатов.
                </p>
              </div>
            </div>

            <div className="stack-sm">
              <div>
                <button
                  type="button"
                  className="btn btn-amber"
                  disabled={syncingCsv}
                  onClick={() => void handleSyncCompanies()}
                >
                  {syncingCsv ? 'Синхронизация...' : 'Обновить реестр компаний из CSV'}
                </button>
              </div>

              {syncNotice && (
                <div className={`alert ${syncNotice.type === 'success' ? 'alert--success' : 'alert--error'}`}>
                  {syncNotice.text}
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  )
}
