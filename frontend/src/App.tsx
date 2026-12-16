import { useEffect, useState } from 'react'
import { api } from './api/client'
import { AuthModal } from './components/AuthModal'
import { Header } from './components/Header'
import { SudokuTab } from './components/SudokuTab'
import { AuthProvider } from './context/AuthContext'
import type { TabId } from './types/api'

function AppContent() {
  const [activeTab, setActiveTab] = useState<TabId>('sudoku')
  const [authModalOpen, setAuthModalOpen] = useState(false)
  const [apiConnected, setApiConnected] = useState<boolean | null>(null)

  useEffect(() => {
    api
      .health()
      .then(() => setApiConnected(true))
      .catch(() => setApiConnected(false))
  }, [])

  return (
    <div className="app-shell">
      <Header
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onOpenAuth={() => setAuthModalOpen(true)}
        apiConnected={apiConnected}
      />

      <main className="page-main">
        {activeTab === 'sudoku' && <SudokuTab onOpenAuth={() => setAuthModalOpen(true)} />}
      </main>

      <footer className="site-footer">
        Омскодоку: Пасьянс • Модуль Д • Команда № 13
      </footer>

      <AuthModal isOpen={authModalOpen} onClose={() => setAuthModalOpen(false)} />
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
