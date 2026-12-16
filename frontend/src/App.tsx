import { useEffect, useState } from 'react'
import { api } from './api/client'
import { AdminTab } from './components/AdminTab'
import { AuthModal } from './components/AuthModal'
import { CompaniesTab } from './components/CompaniesTab'
import { EventsTab } from './components/EventsTab'
import { Header } from './components/Header'
import { SudokuTab } from './components/SudokuTab'
import { AuthProvider, useAuth } from './context/AuthContext'
import type { TabId } from './types/api'

function AppContent() {
  const { role } = useAuth()
  const [activeTab, setActiveTab] = useState<TabId>('events')
  const [authModalOpen, setAuthModalOpen] = useState(false)
  const [apiConnected, setApiConnected] = useState<boolean | null>(null)
  const [eventsTopicFilter, setEventsTopicFilter] = useState<string>('')

  useEffect(() => {
    api
      .health()
      .then(() => setApiConnected(true))
      .catch(() => setApiConnected(false))
  }, [])

  // Redirect off admin tab if user logs out or loses admin role
  useEffect(() => {
    if (activeTab === 'admin' && role !== 'admin') {
      setActiveTab('events')
    }
  }, [activeTab, role])

  const handleNavigateToEventsByTopic = (topic: string) => {
    setEventsTopicFilter(topic)
    setActiveTab('events')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  return (
    <div className="app-shell">
      <Header
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onOpenAuth={() => setAuthModalOpen(true)}
        apiConnected={apiConnected}
      />

      <main className="page-main">
        {activeTab === 'events' && (
          <EventsTab
            initialSearch={eventsTopicFilter}
            onClearInitialSearch={() => setEventsTopicFilter('')}
          />
        )}
        {activeTab === 'companies' && <CompaniesTab />}
        {activeTab === 'sudoku' && <SudokuTab onNavigateToEvents={handleNavigateToEventsByTopic} />}
        {activeTab === 'admin' && role === 'admin' && <AdminTab />}
      </main>

      <footer className="site-footer">
        Омскодоку: Пасьянс • Модуль Д • Команда № 13 • Платформа ИТ-мероприятий и рейтинга компаний Омской области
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
