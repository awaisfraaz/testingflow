import { createContext, useContext, useEffect, useState, useCallback, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import type { User } from '@/types'
import { signInEmployee, useEmployees } from '@/services/demoStore'

const sessionKey = 'tijarat_user'

interface AuthContextType {
  user: User | null
  login: (email: string, password: string) => Promise<string | null>
  logout: () => void
  isLoading: boolean
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

function readSession() {
  try { return localStorage.getItem(sessionKey) } catch { return null }
}

function findSessionEmployee(session: string | null, employees: User[]) {
  if (!session) return null
  try {
    const saved = JSON.parse(session) as { id: string; version: number } | null
    return employees.find((employee) => employee.status === 'Active' && employee.id === saved?.id &&
      (employee.sessionVersion ?? 0) === saved.version) ?? null
  } catch {
    // Previously saved demos stored the seed user email.
    return employees.find((employee) => employee.status === 'Active' && employee.email === session &&
      (employee.sessionVersion ?? 0) === 0) ?? null
  }
}

function clearSession(session: string | null) {
  try {
    if (readSession() === session) localStorage.removeItem(sessionKey)
  } catch {
    // The current tab can still sign out without browser storage.
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState(readSession)
  const [isLoading, setIsLoading] = useState(false)
  const employees = useEmployees()
  const user = findSessionEmployee(session, employees)
  const navigate = useNavigate()

  useEffect(() => {
    if (session && !user) {
      clearSession(session)
      setSession(null)
    } else if (session && user && !session.startsWith('{')) {
      const upgraded = JSON.stringify({ id: user.id, version: user.sessionVersion ?? 0 })
      try { if (readSession() === session) localStorage.setItem(sessionKey, upgraded) } catch { /* Keep the session in this tab. */ }
      setSession(upgraded)
    }
  }, [session, user])

  const login = useCallback(async (email: string, password: string) => {
    setIsLoading(true)
    try {
      const result = await signInEmployee(email, password)
      if (!result.user) return result.error
      const next = JSON.stringify({ id: result.user.id, version: result.user.sessionVersion ?? 0 })
      try { localStorage.setItem(sessionKey, next) } catch { /* Keep the session in this tab. */ }
      setSession(next)
      navigate(result.user.role === 'Admin' ? '/dashboard' : '/conversations')
      return null
    } catch {
      return 'Unable to sign in to the staff demo. Try again.'
    } finally {
      setIsLoading(false)
    }
  }, [navigate])

  const logout = useCallback(() => {
    clearSession(session)
    setSession(null)
    navigate('/login')
  }, [navigate, session])

  return <AuthContext.Provider value={{ user, login, logout, isLoading }}>{children}</AuthContext.Provider>
}

export const useAuth = () => {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
