import { Navigate, Outlet, useLocation } from 'react-router-dom'
import type { Role } from '../types'
import { Loading } from '../components/ui'
import { useAuth } from './context'

// Пускает только вошедших; с ролью — только эту роль. Гость уходит на /login, чужая роль — на главную.
export function RequireAuth({ role }: { role?: Role }) {
  const { user, loading } = useAuth()
  const location = useLocation()
  if (loading) return <Loading />
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />
  if (role && user.role !== role) return <Navigate to="/" replace />
  return <Outlet />
}

// Страницы входа и регистрации: вошедшего пользователя отправляем на главную.
export function GuestOnly() {
  const { user, loading } = useAuth()
  if (loading) return <Loading />
  if (user) return <Navigate to={user.role === 'admin' ? '/admin' : '/'} replace />
  return <Outlet />
}
