import { useCallback, useEffect, useMemo, useState } from 'react'
import { api } from '../api/client'
import type { CompanyItem } from '../types/api'

export function CompaniesTab() {
  const [companies, setCompanies] = useState<CompanyItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [isStub, setIsStub] = useState(false)
  const [search, setSearch] = useState('')
  const [onlyTop10, setOnlyTop10] = useState(false)

  const loadCompanies = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const data = await api.getCompanies()
      const sorted = [...(Array.isArray(data.items) ? data.items : [])].sort(
        (a, b) => (b.rating_score ?? 0) - (a.rating_score ?? 0),
      )
      setCompanies(sorted)
      setIsStub(data.status === 'stub')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось загрузить реестр ИТ-компаний')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadCompanies()
  }, [loadCompanies])

  const rankedCompanies = useMemo(() => {
    return companies.map((company, index) => ({
      ...company,
      rank: index + 1,
      isTop10Computed: company.is_top10 || index < 10,
    }))
  }, [companies])

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase()
    return rankedCompanies.filter((company) => {
      if (onlyTop10 && !company.isTop10Computed) return false
      if (!query) return true
      return (
        company.name.toLowerCase().includes(query) ||
        company.inn.toLowerCase().includes(query) ||
        (company.region || '').toLowerCase().includes(query)
      )
    })
  }, [rankedCompanies, search, onlyTop10])

  const top10Count = rankedCompanies.filter((c) => c.isTop10Computed).length

  const getRankBadgeClass = (rank: number, isTop10: boolean) => {
    if (rank === 1) return 'rank-badge rank-badge--gold'
    if (rank === 2) return 'rank-badge rank-badge--silver'
    if (rank === 3) return 'rank-badge rank-badge--bronze'
    if (isTop10) return 'rank-badge rank-badge--top10'
    return 'rank-badge'
  }

  return (
    <div className="stack-lg">
      <div className="section-header">
        <div>
          <h2 className="section-title">ТОП-10 лучших ИТ-компаний Омского региона</h2>
          <p className="section-subtitle">
            Рейтинг аккредитованных ИТ-компаний на основе их вклада в популяризацию ИТ и проведение мероприятий.
          </p>
        </div>

        <button type="button" className="btn btn-secondary btn-sm" onClick={() => void loadCompanies()} disabled={loading}>
          {loading ? 'Обновление...' : 'Обновить рейтинг'}
        </button>
      </div>

      {/* Summary & Search */}
      <section className="panel">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '1rem',
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap', alignItems: 'center' }}>
            <button
              type="button"
              className={`btn btn-sm ${!onlyTop10 ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setOnlyTop10(false)}
            >
              Все компании ({companies.length})
            </button>
            <button
              type="button"
              className={`btn btn-sm ${onlyTop10 ? 'btn-amber' : 'btn-secondary'}`}
              onClick={() => setOnlyTop10(true)}
            >
              ★ ТОП-10 лучших ({top10Count})
            </button>
          </div>

          <input
            type="text"
            className="input"
            style={{ maxWidth: '320px' }}
            placeholder="Поиск по названию или ИНН..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </section>

      {isStub && (
        <div className="alert alert--info">
          Бэкенд-роутер <code>/api/companies</code> сейчас отвечает в режиме заглушки — после слияния бэкенд-веток здесь отобразится полный рейтинг аккредитованных ИТ-компаний Омска.
        </div>
      )}

      {error && <div className="alert alert--error">{error}</div>}

      {loading ? (
        <div className="empty-state">
          <h3>Загрузка рейтинга...</h3>
          <p>Рассчитываем показатели аккредитованных ИТ-компаний региона.</p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="empty-state">
          <h3>Компании не найдены</h3>
          <p>{search ? 'Попробуйте изменить поисковый запрос.' : 'Реестр аккредитованных ИТ-компаний пока пуст.'}</p>
        </div>
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Место</th>
                <th>Компания и статус</th>
                <th>ИНН</th>
                <th className="num">Всего меропр.</th>
                <th className="num">За год</th>
                <th className="num">Всего дней</th>
                <th className="num">Дней за год</th>
                <th className="num">Аудиторий</th>
                <th className="num">Рейтинг</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((company) => {
                const m = company.metrics
                return (
                  <tr
                    key={company.id}
                    className={company.isTop10Computed ? 'company-row--top10' : undefined}
                  >
                    <td>
                      <span className={getRankBadgeClass(company.rank, company.isTop10Computed)}>
                        {company.rank}
                      </span>
                    </td>
                    <td>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                          <strong>{company.name}</strong>
                          {company.isTop10Computed && (
                            <span className="badge badge--top10">★ ТОП-10 лучших ИТ-компаний региона</span>
                          )}
                        </div>
                        <span style={{ fontSize: '0.8rem', color: 'var(--text-light)' }}>
                          {company.region || 'Омская область'} • Аккредитация: {company.accreditation_status || 'Действует'}
                        </span>
                      </div>
                    </td>
                    <td style={{ fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{company.inn}</td>
                    <td className="num">{m ? m.total_events : '—'}</td>
                    <td className="num">{m ? m.last_year_events : '—'}</td>
                    <td className="num">{m ? m.total_days : '—'}</td>
                    <td className="num">{m ? m.last_year_days : '—'}</td>
                    <td className="num">{m ? m.unique_audiences : '—'}</td>
                    <td className="num">
                      <span className={`score-pill ${company.isTop10Computed ? 'score-pill--top10' : ''}`}>
                        {Number(company.rating_score ?? 0).toFixed(2)}
                      </span>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
