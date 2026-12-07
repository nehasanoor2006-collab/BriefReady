import React, { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { api, getStoredToken, setStoredToken } from '../lib/api'
import type { HealthStatus, User } from '../types'

interface AuthContextValue {
  user: User | null
  loading: boolean
  health: HealthStatus | null
  login: (email: string, password: string) => Promise<void>
  signup: (payload: {
    full_name: string
    email: string
    password: string
    company: string
  }) => Promise<void>
  logout: () => void
  refreshHealth: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined)

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState<boolean>(true)
  const [health, setHealth] = useState<HealthStatus | null>(null)

  const refreshHealth = useCallback(async () => {
    try {
      const data = await api.health()
      setHealth(data)
    } catch {
      setHealth(null)
    }
  }, [])

  useEffect(() => {
    let active = true
    async function bootstrap() {
      await refreshHealth()
      const token = getStoredToken()
      if (!token) {
        if (active) setLoading(false)
        return
      }
      try {
        const me = await api.me()
        if (active) setUser(me)
      } catch {
        setStoredToken(null)
        if (active) setUser(null)
      } finally {
        if (active) setLoading(false)
      }
    }
    void bootstrap()
    return () => {
      active = false
    }
  }, [refreshHealth])

  const login = useCallback(async (email: string, password: string) => {
    const res = await api.login({ email, password })
    setStoredToken(res.access_token)
    setUser(res.user)
  }, [])

  const signup = useCallback(
    async (payload: {
      full_name: string
      email: string
      password: string
      company: string
    }) => {
      const res = await api.signup(payload)
      setStoredToken(res.access_token)
      setUser(res.user)
    },
    [],
  )

  const logout = useCallback(() => {
    setStoredToken(null)
    setUser(null)
  }, [])

  return (
    <AuthContext.Provider
      value={{ user, loading, health, login, signup, logout, refreshHealth }}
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
