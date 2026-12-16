import { createContext, useContext, useState, type ReactNode } from 'react'
import { api, setStoredToken } from '../api/client'
import type { User, UserRole } from '../types/api'

const USER_STORAGE_KEY = 'omskodoku_user'

function loadStoredUser(): User | null {
  try {
    const raw = localStorage.getItem(USER_STORAGE_KEY)
    if (!raw) return null
    return JSON.parse(raw) as User
  } catch {
    return null
  }
}

function saveStoredUser(user: User | null): void {
  try {
    if (user) {
      localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user))
    } else {
      localStorage.removeItem(USER_STORAGE_KEY)
    }
  } catch {
    // Ignore storage errors
  }
}

interface AuthContextValue {
  user: User | null
  role: UserRole
  isAuthenticated: boolean
  login: (username: string, password: string) => Promise<void>
  verifyEmailLogin: (email: string, code: string) => Promise<void>
  logout: () => void
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(() => loadStoredUser())

  const role: UserRole = user?.role ?? 'guest'

  const login = async (username: string, password: string) => {
    const response = await api.login({ username: username.trim(), password })

    if (response.status === 'stub' && !response.access_token) {
      throw new Error('Сервис авторизации на сервере пока работает в режиме заглушки')
    }

    if (!response.access_token || !response.user) {
      throw new Error(response.message || 'Неверный ответ сервера при авторизации')
    }

    setStoredToken(response.access_token)
    saveStoredUser(response.user)
    setUser(response.user)
  }

  const verifyEmailLogin = async (email: string, code: string) => {
    const response = await api.verifyEmailCode({ email: email.trim(), code: code.trim() })
    if (!response.access_token || !response.user) {
      throw new Error(response.message || 'Неверный ответ сервера при проверке кода')
    }
    setStoredToken(response.access_token)
    saveStoredUser(response.user)
    setUser(response.user)
  }

  const logout = () => {
    setStoredToken(null)
    saveStoredUser(null)
    setUser(null)
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        role,
        isAuthenticated: Boolean(user),
        login,
        verifyEmailLogin,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider')
  }
  return ctx
}

export const ROLE_LABELS: Record<UserRole, string> = {
  guest: 'Гость',
  player: 'Игрок',
  partner: 'Партнёр',
  moderator: 'Модератор',
  admin: 'Администратор',
}
