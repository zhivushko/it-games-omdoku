import { useEffect, useState } from 'react'
import { api } from './api/client'
import { Header } from './components/Header'
import { HomeTab } from './components/HomeTab'
import { ProfileTab } from './components/ProfileTab'
import { QuizTab } from './components/QuizTab'
import { SituationsTab } from './components/SituationsTab'
import { SudokuTab } from './components/SudokuTab'
import { WordleTab } from './components/WordleTab'
import { AuthProvider, useAuth } from './context/AuthContext'
import type { TabId } from './types/api'

function AppContent() {
  const { authError, clearAuthError } = useAuth()
  const [activeTab, setActiveTab] = useState<TabId>('home')
  const [apiConnected, setApiConnected] = useState<boolean | null>(null)

  useEffect(() => {
    api
      .health()
      .then(() => setApiConnected(true))
      .catch(() => setApiConnected(false))
  }, [])

  return (
    <div className="app-shell">
      <Header activeTab={activeTab} onSelectTab={setActiveTab} apiConnected={apiConnected} />

      <main className="page-main">
        {authError && (
          <div
            className="alert alert--error"
            style={{ marginBottom: '1rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
          >
            <span>{authError}</span>
            <button type="button" className="icon-btn" onClick={clearAuthError} aria-label="Закрыть">
              ✕
            </button>
          </div>
        )}
        {activeTab === 'home' && <HomeTab onNavigateTab={setActiveTab} />}
        {activeTab === 'sudoku' && <SudokuTab />}
        {activeTab === 'wordle' && <WordleTab />}
        {activeTab === 'situations' && <SituationsTab />}
        {activeTab === 'quiz' && <QuizTab onNavigateTab={setActiveTab} />}
        {activeTab === 'profile' && <ProfileTab onNavigateTab={setActiveTab} />}
      </main>

      <footer className="site-footer">
        ОмДоку • Игровая платформа ИТ-профориентации Омской области
      </footer>
    </div>
  )
}

export default function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  )
}
