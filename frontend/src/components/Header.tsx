import { ROLE_LABELS, useAuth } from '../context/AuthContext'
import type { TabId } from '../types/api'

interface HeaderProps {
  activeTab: TabId
  onSelectTab: (tab: TabId) => void
  apiConnected: boolean | null
}

const TABS: { id: TabId; label: string }[] = [
  { id: 'home', label: 'Главная' },
  { id: 'sudoku', label: 'Сетка 3×3' },
  { id: 'wordle', label: 'Wordle' },
  { id: 'situations', label: 'Ситуации' },
  { id: 'quiz', label: 'Тест: ИТ-специальность' },
  { id: 'profile', label: 'Профиль' },
]

export function Header({ activeTab, onSelectTab, apiConnected }: HeaderProps) {
  const { user, role, isAuthenticated, loginWithYandex, logout } = useAuth()

  return (
    <header className="site-header">
      <div className="header-inner">
        <button
          type="button"
          className="brand-block brand-block--clickable"
          onClick={() => onSelectTab('home')}
          title="На главную «ОмДоку»"
        >
          <div className="brand-logo" aria-hidden="true">
            <img src="./favicon.svg" alt="" className="brand-logo-img" />
          </div>
          <div>
            <div className="brand-title-row">
              <h1 className="brand-title">ОмДоку</h1>
              {apiConnected !== null && (
                <span
                  className={`status-dot ${apiConnected ? 'status-dot--ok' : 'status-dot--err'}`}
                  title={apiConnected ? 'Сервер подключён' : 'Сервер недоступен'}
                />
              )}
            </div>
            <p className="brand-subtitle">Игровая платформа ИТ-профориентации Омской области</p>
          </div>
        </button>

        <div className="auth-controls">
          <div className="role-pill">
            <span className="role-pill-label">{ROLE_LABELS[role]}</span>
            {user && <span className="role-pill-user">• {user.full_name || user.username}</span>}
          </div>

          {isAuthenticated ? (
            <button type="button" className="btn btn-secondary btn-sm" onClick={logout}>
              Выйти
            </button>
          ) : (
            <button type="button" className="btn btn-primary btn-sm" onClick={loginWithYandex}>
              Войти через Яндекс ID
            </button>
          )}
        </div>
      </div>

      <nav className="main-nav" aria-label="Игровые режимы">
        <div className="main-nav-inner">
          {TABS.map((tab) => (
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
