import { useEffect, useState, type ReactNode } from 'react'
import * as api from '../api'
import type { User } from '../types'
import { AuthContext, type AuthState } from './context'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    // Сервер недоступен — считаем, что вход не выполнен: на странице входа будет видна ошибка.
    api
      .me()
      .then(setUser)
      .catch(() => setUser(null))
      .finally(() => setLoading(false))
  }, [])

  const value: AuthState = {
    user,
    loading,
    async login(email, password) {
      const u = await api.login(email, password)
      setUser(u)
      return u
    },
    async register(input) {
      const u = await api.register(input)
      setUser(u)
      return u
    },
    async logout() {
      await api.logout()
      setUser(null)
    },
    setUser,
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
