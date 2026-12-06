// Провайдер сессии и защита страниц по роли. Сам контекст и useAuth() — в auth-context.js.
import { useEffect, useState } from 'react'
import { Navigate } from 'react-router'
import { api } from './api'
import { AuthContext, useAuth } from './auth-context'
import { Skeleton } from './components/UI.jsx'

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)

  // При открытии сайта спрашиваем сервер: есть ли активная сессия
  useEffect(() => {
    api('/auth/me')
      .then(setUser)
      .catch(() => setUser(null))
      .finally(() => setLoading(false))
  }, [])

  const login = async (email, password) => {
    const u = await api('/auth/login', { method: 'POST', body: { email, password } })
    setUser(u)
    return u
  }

  const register = async data => {
    const u = await api('/auth/register', { method: 'POST', body: data })
    setUser(u)
    return u
  }

  const logout = async () => {
    await api('/auth/logout', { method: 'POST', body: {} })
    setUser(null)
  }

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  )
}

// Страница только для указанной роли. Остальных отправляем на вход.
// Это удобство для пользователя; настоящая проверка прав — на сервере.
export function RequireRole({ role, children }) {
  const { user, loading } = useAuth()
  if (loading) return <div className="page"><Skeleton /></div>
  if (!user || user.role !== role) return <Navigate to="/login" replace />
  return children
}
