import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { api } from '../api/client'
import { useAuth } from '../context/AuthContext'
import type { EventFilters, EventItem, EventPayload } from '../types/api'

interface EventsTabProps {
  initialSearch?: string
  onClearInitialSearch?: () => void
}

const EMPTY_EVENT_FORM: EventPayload = {
  title: '',
  date_start: '',
  date_end: '',
  month_label: '',
  target_audience: '',
  description: '',
  organizer: '',
}

function formatDateRange(start?: string, end?: string): string {
  if (!start && !end) return 'Даты уточняются'
  const fmt = (iso: string) => {
    const parts = iso.split('-')
    if (parts.length !== 3) return iso
    return `${parts[2]}.${parts[1]}.${parts[0]}`
  }
  if (start && end && start !== end) {
    return `${fmt(start)} — ${fmt(end)}`
  }
  return fmt(start || end || '')
}

function downloadTemplate(format: 'csv' | 'json') {
  const filename = format === 'csv' ? 'events_template.csv' : 'events_template.json'
  const content =
    format === 'csv'
      ? [
          'title;date_start;date_end;month_label;target_audience;description;organizer',
          'Хакатон по ИИ в Омске;2027-04-15;2027-04-17;Апрель 2027 г.;Студенты вузов;Командное соревнование по машинному обучению;ООО «ОмскИТ»',
        ].join('\n')
      : JSON.stringify(
          [
            {
              title: 'Хакатон по ИИ в Омске',
              date_start: '2027-04-15',
              date_end: '2027-04-17',
              month_label: 'Апрель 2027 г.',
              target_audience: 'Студенты вузов',
              description: 'Командное соревнование по машинному обучению',
              organizer: 'ООО «ОмскИТ»',
            },
          ],
          null,
          2,
        )

  const blob = new Blob([content], {
    type: format === 'csv' ? 'text/csv;charset=utf-8;' : 'application/json;charset=utf-8;',
  })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}

export function EventsTab({ initialSearch = '', onClearInitialSearch }: EventsTabProps) {
  const { role } = useAuth()

  const [filters, setFilters] = useState<EventFilters>({
    search: initialSearch,
    month_label: '',
    target_audience: '',
    organizer: '',
    date_from: '',
    date_to: '',
  })

  const [events, setEvents] = useState<EventItem[]>([])
  const [nearestEventId, setNearestEventId] = useState<number | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [isStub, setIsStub] = useState(false)

  // Partner upload state
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [uploading, setUploading] = useState(false)
  const [uploadMessage, setUploadMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  // Moderator pending queue state
  const [pendingEvents, setPendingEvents] = useState<EventItem[]>([])
  const [pendingLoading, setPendingLoading] = useState(false)
  const [approvingId, setApprovingId] = useState<number | null>(null)
  const [modNotice, setModNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  // Moderator create/edit modal state
  const [editorOpen, setEditorOpen] = useState(false)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [formState, setFormState] = useState<EventPayload>(EMPTY_EVENT_FORM)
  const [savingEvent, setSavingEvent] = useState(false)
  const [editorError, setEditorError] = useState<string | null>(null)

  const eventRefs = useRef<Map<number, HTMLElement>>(new Map())
  const didAutoScrollRef = useRef(false)

  useEffect(() => {
    if (initialSearch) {
      setFilters((prev) => ({ ...prev, search: initialSearch }))
    }
  }, [initialSearch])

  const loadEvents = useCallback(async (activeFilters: EventFilters) => {
    setLoading(true)
    setError(null)
    try {
      const data = await api.getEvents(activeFilters)
      setEvents(Array.isArray(data.items) ? data.items : [])
      setNearestEventId(data.nearest_event_id ?? null)
      setIsStub(data.status === 'stub')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось загрузить мероприятия')
    } finally {
      setLoading(false)
    }
  }, [])

  const loadPending = useCallback(async () => {
    if (role !== 'moderator') {
      setPendingEvents([])
      return
    }
    setPendingLoading(true)
    try {
      const data = await api.getPendingEvents()
      setPendingEvents(Array.isArray(data.items) ? data.items : [])
    } catch {
      // Keep UI clean if pending endpoint is unavailable
    } finally {
      setPendingLoading(false)
    }
  }, [role])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadEvents(filters)
    }, 200)
    return () => window.clearTimeout(timer)
  }, [filters, loadEvents])

  useEffect(() => {
    void loadPending()
  }, [loadPending])

  // Auto-scroll to nearest event when tab opens and events load
  useEffect(() => {
    if (didAutoScrollRef.current || loading || !nearestEventId) return
    const target = eventRefs.current.get(nearestEventId)
    if (target) {
      didAutoScrollRef.current = true
      target.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }
  }, [events, nearestEventId, loading])

  const scrollToNearest = () => {
    if (!nearestEventId) return
    const target = eventRefs.current.get(nearestEventId)
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }
  }

  const resetFilters = () => {
    setFilters({
      search: '',
      month_label: '',
      target_audience: '',
      organizer: '',
      date_from: '',
      date_to: '',
    })
    onClearInitialSearch?.()
  }

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    setSelectedFile(e.target.files?.[0] ?? null)
    setUploadMessage(null)
  }

  const handlePartnerUpload = async (e: FormEvent) => {
    e.preventDefault()
    if (!selectedFile) {
      setUploadMessage({ type: 'error', text: 'Выберите CSV или JSON файл с мероприятиями' })
      return
    }
    setUploading(true)
    setUploadMessage(null)
    try {
      const res = await api.uploadEventsFile(selectedFile)
      if (res.status === 'stub') {
        setUploadMessage({ type: 'error', text: 'Эндпоинт импорта мероприятий пока в режиме заглушки' })
      } else {
        const count = res.imported_count ?? 0
        setUploadMessage({
          type: 'success',
          text: `Загружено мероприятий: ${count}. Заявки отправлены на модерацию (pending).`,
        })
        setSelectedFile(null)
      }
    } catch (err) {
      setUploadMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Ошибка загрузки файла',
      })
    } finally {
      setUploading(false)
    }
  }

  const openCreateModal = () => {
    setEditingId(null)
    setFormState(EMPTY_EVENT_FORM)
    setEditorError(null)
    setEditorOpen(true)
  }

  const openEditModal = (ev: EventItem) => {
    setEditingId(ev.id)
    setFormState({
      title: ev.title || '',
      date_start: ev.date_start || '',
      date_end: ev.date_end || '',
      month_label: ev.month_label || '',
      target_audience: ev.target_audience || '',
      description: ev.description || '',
      organizer: ev.organizer || '',
    })
    setEditorError(null)
    setEditorOpen(true)
  }

  const handleSaveEvent = async (e: FormEvent) => {
    e.preventDefault()
    if (!formState.title.trim()) {
      setEditorError('Укажите название мероприятия')
      return
    }
    setSavingEvent(true)
    setEditorError(null)
    try {
      if (editingId !== null) {
        await api.updateEvent(editingId, formState)
        setModNotice({ type: 'success', text: `Мероприятие «${formState.title}» обновлено.` })
      } else {
        await api.createEvent(formState)
        setModNotice({ type: 'success', text: `Мероприятие «${formState.title}» добавлено в календарь.` })
      }
      setEditorOpen(false)
      void loadEvents(filters)
    } catch (err) {
      setEditorError(err instanceof Error ? err.message : 'Не удалось сохранить мероприятие')
    } finally {
      setSavingEvent(false)
    }
  }

  const handleApproveEvent = async (id: number) => {
    setApprovingId(id)
    setModNotice(null)
    try {
      await api.approveEvent(id)
      setModNotice({ type: 'success', text: `Заявка #${id} одобрена и опубликована в календаре.` })
      await Promise.all([loadPending(), loadEvents(filters)])
    } catch (err) {
      setModNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Не удалось одобрить заявку',
      })
    } finally {
      setApprovingId(null)
    }
  }

  const hasActiveFilters = Object.values(filters).some((v) => Boolean(v && v.trim()))

  return (
    <div className="stack-lg">
      <div className="section-header">
        <div>
          <h2 className="section-title">Календарь ИТ-мероприятий Омской области</h2>
          <p className="section-subtitle">
            План мероприятий по популяризации ИТ. События организаторов из ТОП-10 отмечены значком «Особо рекомендуем».
          </p>
        </div>

        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          {nearestEventId && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={scrollToNearest}>
              ↓ К ближайшему мероприятию
            </button>
          )}
          {role === 'moderator' && (
            <button type="button" className="btn btn-primary btn-sm" onClick={openCreateModal}>
              + Добавить мероприятие
            </button>
          )}
        </div>
      </div>

      {/* Partner CSV/JSON Upload Panel */}
      {role === 'partner' && (
        <section className="panel">
          <div className="panel-header">
            <div>
              <h3 className="panel-title">Загрузка мероприятий партнёра (CSV / JSON)</h3>
              <p className="modal-subtitle">
                Импортированные записи сохраняются со статусом <strong>pending</strong> и публикуются после проверки модератором.
              </p>
            </div>
            <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
              <button type="button" className="chip-btn" onClick={() => downloadTemplate('csv')}>
                Скачать CSV-шаблон
              </button>
              <button type="button" className="chip-btn" onClick={() => downloadTemplate('json')}>
                Скачать JSON-шаблон
              </button>
            </div>
          </div>

          <form onSubmit={handlePartnerUpload} className="stack-sm">
            <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', alignItems: 'center' }}>
              <input
                type="file"
                accept=".csv,.json,text/csv,application/json"
                onChange={handleFileChange}
                className="input"
                style={{ maxWidth: '380px' }}
              />
              <button type="submit" className="btn btn-primary" disabled={uploading || !selectedFile}>
                {uploading ? 'Загрузка...' : 'Отправить на модерацию'}
              </button>
            </div>
            {uploadMessage && (
              <div className={`alert ${uploadMessage.type === 'success' ? 'alert--success' : 'alert--error'}`}>
                {uploadMessage.text}
              </div>
            )}
          </form>
        </section>
      )}

      {/* Moderator Pending Queue */}
      {role === 'moderator' && (
        <section className="panel">
          <div className="panel-header">
            <h3 className="panel-title">
              Заявки партнёров на модерацию{' '}
              <span className="badge badge--pending">{pendingEvents.length}</span>
            </h3>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => void loadPending()} disabled={pendingLoading}>
              {pendingLoading ? 'Обновление...' : 'Обновить очередь'}
            </button>
          </div>

          {modNotice && (
            <div
              className={`alert ${modNotice.type === 'success' ? 'alert--success' : 'alert--error'}`}
              style={{ marginBottom: '0.85rem' }}
            >
              {modNotice.text}
            </div>
          )}

          {pendingEvents.length === 0 ? (
            <p className="modal-subtitle">Нет заявок, ожидающих подтверждения.</p>
          ) : (
            <div className="stack-sm">
              {pendingEvents.map((ev) => (
                <div key={ev.id} className="event-card">
                  <div className="event-date-col">
                    <span className="event-month">{ev.month_label || 'Без месяца'}</span>
                    <span className="event-dates">{formatDateRange(ev.date_start, ev.date_end)}</span>
                  </div>
                  <div className="event-body">
                    <div className="event-badges">
                      <span className="badge badge--pending">Ожидает одобрения</span>
                    </div>
                    <h4 className="event-title">{ev.title}</h4>
                    {ev.description && <p className="event-description">{ev.description}</p>}
                    <div className="event-meta">
                      <span>
                        <strong>Аудитория:</strong> {ev.target_audience || '—'}
                      </span>
                      <span>
                        <strong>Ответственный:</strong> {ev.organizer || '—'}
                      </span>
                    </div>
                  </div>
                  <div>
                    <button
                      type="button"
                      className="btn btn-success btn-sm"
                      disabled={approvingId === ev.id}
                      onClick={() => void handleApproveEvent(ev.id)}
                    >
                      {approvingId === ev.id ? 'Одобрение...' : 'Одобрить'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Search & Analytical Filters */}
      <section className="panel">
        <div className="panel-header">
          <h3 className="panel-title">Поиск и фильтрация</h3>
          {hasActiveFilters && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={resetFilters}>
              Сбросить фильтры
            </button>
          )}
        </div>

        <div className="filters-grid">
          <div className="field">
            <label htmlFor="ev-search">Название / описание / тема</label>
            <input
              id="ev-search"
              type="text"
              className="input"
              placeholder="Поиск по ключевым словам..."
              value={filters.search || ''}
              onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value }))}
            />
          </div>

          <div className="field">
            <label htmlFor="ev-month">Месяц</label>
            <input
              id="ev-month"
              type="text"
              className="input"
              placeholder="Например, Сентябрь 2027"
              value={filters.month_label || ''}
              onChange={(e) => setFilters((f) => ({ ...f, month_label: e.target.value }))}
            />
          </div>

          <div className="field">
            <label htmlFor="ev-audience">Целевая аудитория</label>
            <input
              id="ev-audience"
              type="text"
              className="input"
              placeholder="Школьники, студенты..."
              value={filters.target_audience || ''}
              onChange={(e) => setFilters((f) => ({ ...f, target_audience: e.target.value }))}
            />
          </div>

          <div className="field">
            <label htmlFor="ev-organizer">Ответственный / организатор</label>
            <input
              id="ev-organizer"
              type="text"
              className="input"
              placeholder="Компания или ведомство"
              value={filters.organizer || ''}
              onChange={(e) => setFilters((f) => ({ ...f, organizer: e.target.value }))}
            />
          </div>

          <div className="field">
            <label htmlFor="ev-date-from">Дата с</label>
            <input
              id="ev-date-from"
              type="date"
              className="input"
              value={filters.date_from || ''}
              onChange={(e) => setFilters((f) => ({ ...f, date_from: e.target.value }))}
            />
          </div>

          <div className="field">
            <label htmlFor="ev-date-to">Дата по</label>
            <input
              id="ev-date-to"
              type="date"
              className="input"
              value={filters.date_to || ''}
              onChange={(e) => setFilters((f) => ({ ...f, date_to: e.target.value }))}
            />
          </div>
        </div>
      </section>

      {isStub && (
        <div className="alert alert--info">
          Бэкенд-роутер <code>/api/events</code> сейчас отвечает в режиме заглушки — после слияния бэкенд-веток здесь автоматически отобразятся все мероприятия из БД.
        </div>
      )}

      {error && <div className="alert alert--error">{error}</div>}

      {/* Events List */}
      {loading ? (
        <div className="empty-state">
          <h3>Загрузка мероприятий...</h3>
          <p>Получаем актуальный график событий Омской области.</p>
        </div>
      ) : events.length === 0 ? (
        <div className="empty-state">
          <h3>Мероприятия не найдены</h3>
          <p>
            {hasActiveFilters
              ? 'Попробуйте изменить или сбросить параметры фильтрации.'
              : 'В календаре пока нет опубликованных мероприятий.'}
          </p>
        </div>
      ) : (
        <div className="events-list">
          {events.map((ev) => {
            const isNearest = nearestEventId !== null && ev.id === nearestEventId
            const isRecommended = Boolean(ev.is_recommended)

            return (
              <article
                key={ev.id}
                ref={(node) => {
                  if (node) eventRefs.current.set(ev.id, node)
                  else eventRefs.current.delete(ev.id)
                }}
                className={[
                  'event-card',
                  isNearest ? 'event-card--nearest' : '',
                  isRecommended ? 'event-card--recommended' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
              >
                <div className="event-date-col">
                  <span className="event-month">{ev.month_label || 'Календарь ИТ'}</span>
                  <span className="event-dates">{formatDateRange(ev.date_start, ev.date_end)}</span>
                </div>

                <div className="event-body">
                  {(isNearest || isRecommended) && (
                    <div className="event-badges">
                      {isNearest && <span className="badge badge--nearest">● Ближайшее мероприятие</span>}
                      {isRecommended && <span className="badge badge--recommended">★ Особо рекомендуем</span>}
                    </div>
                  )}

                  <h3 className="event-title">{ev.title}</h3>
                  {ev.description && <p className="event-description">{ev.description}</p>}

                  <div className="event-meta">
                    <span>
                      <strong>Аудитория:</strong> {ev.target_audience || 'Не указана'}
                    </span>
                    <span>
                      <strong>Ответственный:</strong> {ev.organizer || 'Не указан'}
                    </span>
                  </div>
                </div>

                {role === 'moderator' && (
                  <div>
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => openEditModal(ev)}>
                      Редактировать
                    </button>
                  </div>
                )}
              </article>
            )
          })}
        </div>
      )}

      {/* Moderator Create/Edit Modal */}
      {editorOpen && (
        <div className="modal-backdrop" onClick={() => setEditorOpen(false)} role="dialog" aria-modal="true">
          <div className="modal-card modal-card--wide" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h3 className="modal-title">
                  {editingId !== null ? 'Редактирование мероприятия' : 'Новое мероприятие'}
                </h3>
                <p className="modal-subtitle">Заполните аналитические поля календарного графика</p>
              </div>
              <button type="button" className="icon-btn" onClick={() => setEditorOpen(false)} aria-label="Закрыть">
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveEvent} className="stack-md">
              <div className="field">
                <label htmlFor="ev-form-title">Название мероприятия *</label>
                <input
                  id="ev-form-title"
                  type="text"
                  className="input"
                  required
                  value={formState.title}
                  onChange={(e) => setFormState((s) => ({ ...s, title: e.target.value }))}
                />
              </div>

              <div className="form-grid-3">
                <div className="field">
                  <label htmlFor="ev-form-start">Дата начала</label>
                  <input
                    id="ev-form-start"
                    type="date"
                    className="input"
                    value={formState.date_start}
                    onChange={(e) => setFormState((s) => ({ ...s, date_start: e.target.value }))}
                  />
                </div>
                <div className="field">
                  <label htmlFor="ev-form-end">Дата окончания</label>
                  <input
                    id="ev-form-end"
                    type="date"
                    className="input"
                    value={formState.date_end}
                    onChange={(e) => setFormState((s) => ({ ...s, date_end: e.target.value }))}
                  />
                </div>
                <div className="field">
                  <label htmlFor="ev-form-month">Месяц (метка)</label>
                  <input
                    id="ev-form-month"
                    type="text"
                    className="input"
                    placeholder="Сентябрь 2027 г."
                    value={formState.month_label}
                    onChange={(e) => setFormState((s) => ({ ...s, month_label: e.target.value }))}
                  />
                </div>
              </div>

              <div className="form-grid-2">
                <div className="field">
                  <label htmlFor="ev-form-audience">Целевая аудитория</label>
                  <input
                    id="ev-form-audience"
                    type="text"
                    className="input"
                    placeholder="Обучающиеся 1–11 кл."
                    value={formState.target_audience}
                    onChange={(e) => setFormState((s) => ({ ...s, target_audience: e.target.value }))}
                  />
                </div>
                <div className="field">
                  <label htmlFor="ev-form-organizer">Ответственный / организатор</label>
                  <input
                    id="ev-form-organizer"
                    type="text"
                    className="input"
                    placeholder="ООО «ОмскИТ»"
                    value={formState.organizer}
                    onChange={(e) => setFormState((s) => ({ ...s, organizer: e.target.value }))}
                  />
                </div>
              </div>

              <div className="field">
                <label htmlFor="ev-form-desc">Описание</label>
                <textarea
                  id="ev-form-desc"
                  className="textarea"
                  value={formState.description}
                  onChange={(e) => setFormState((s) => ({ ...s, description: e.target.value }))}
                />
              </div>

              {editorError && <div className="alert alert--error">{editorError}</div>}

              <div className="modal-actions">
                <button type="button" className="btn btn-secondary" onClick={() => setEditorOpen(false)}>
                  Отмена
                </button>
                <button type="submit" className="btn btn-primary" disabled={savingEvent}>
                  {savingEvent ? 'Сохранение...' : editingId !== null ? 'Сохранить изменения' : 'Добавить'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
