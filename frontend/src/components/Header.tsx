import { ROLE_LABELS, useAuth } from '../context/AuthContext'
import type { TabId } from '../types/api'

interface HeaderProps {
  activeTab: TabId
  onSelectTab: (tab: TabId) => void
  onOpenAuth: () => void
  apiConnected: boolean | null
}

const TABS: { id: TabId; label: string; adminOnly?: boolean }[] = [
  { id: 'sudoku', label: 'Пасьянс дня 3×3' },
]

export function Header({ activeTab, onSelectTab, onOpenAuth, apiConnected }: HeaderProps) {
  const { user, role, isAuthenticated, logout } = useAuth()

  const visibleTabs = TABS.filter((tab) => !tab.adminOnly || role === 'admin')

  return (
    <header className="site-header">
      <div className="header-inner">
        <div className="brand-block">
          <div className="brand-logo" aria-hidden="true">
            <span>3×3</span>
          </div>
          <div>
            <div className="brand-title-row">
              <h1 className="brand-title">Омскодоку: Пасьянс</h1>
              {apiConnected !== null && (
                <span
                  className={`status-dot ${apiConnected ? 'status-dot--ok' : 'status-dot--err'}`}
                  title={apiConnected ? 'Backend API подключён' : 'Backend API недоступен'}
                />
              )}
            </div>
            <p className="brand-subtitle">Профориентационное судоку 3×3 и статистика игрока</p>
          </div>
        </div>

        <div className="auth-controls">
          <div className={`role-pill role-pill--${role}`}>
            <span className="role-pill-label">{ROLE_LABELS[role]}</span>
            {user && <span className="role-pill-user">• {user.full_name || user.username}</span>}
          </div>

          {isAuthenticated ? (
            <button type="button" className="btn btn-secondary btn-sm" onClick={logout}>
              Выйти
            </button>
          ) : (
            <button type="button" className="btn btn-primary btn-sm" onClick={onOpenAuth}>
              Войти
            </button>
          )}
        </div>
      </div>

      <nav className="main-nav" aria-label="Основные разделы">
        <div className="main-nav-inner">
          {visibleTabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              className={`nav-tab ${activeTab === tab.id ? 'nav-tab--active' : ''}`}
              onClick={() => onSelectTab(tab.id)}
              aria-current={activeTab === tab.id ? 'page' : undefined}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </nav>
    </header>
  )
}
