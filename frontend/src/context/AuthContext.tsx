import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { api, getStoredToken, setStoredToken } from '../api/client'
import type { User, UserRole } from '../types/api'

const USER_STORAGE_KEY = 'omdoku_user'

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
  authError: string | null
  clearAuthError: () => void
  loginWithYandex: () => void
  logout: () => void
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(() => loadStoredUser())
  const [authError, setAuthError] = useState<string | null>(null)
  const role: UserRole = user ? 'player' : 'guest'

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const tokenFromUrl = params.get('auth_token')
    const errorFromUrl = params.get('auth_error')

    if (tokenFromUrl || errorFromUrl) {
      window.history.replaceState({}, '', window.location.pathname)
    }

    if (errorFromUrl) {
      setAuthError(`Не удалось войти через Яндекс ID (${errorFromUrl})`)
      return
    }

    if (tokenFromUrl) {
      setStoredToken(tokenFromUrl)
    }

    const activeToken = tokenFromUrl || getStoredToken()
    if (!activeToken) return

    api
      .me()
      .then((res) => {
        if (res.user && res.user.id !== null) {
          const player = res.user as User
          saveStoredUser(player)
          setUser(player)
        } else {
          setStoredToken(null)
          saveStoredUser(null)
          setUser(null)
        }
      })
      .catch(() => {
        setStoredToken(null)
        saveStoredUser(null)
        setUser(null)
      })
  }, [])

  const loginWithYandex = () => {
    window.location.href = api.getYandexLoginUrl()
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
        authError,
        clearAuthError: () => setAuthError(null),
        loginWithYandex,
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
}
