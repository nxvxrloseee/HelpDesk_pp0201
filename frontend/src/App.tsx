import { BrowserRouter, Link, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider } from './auth/AuthContext'
import { useAuth } from './auth/context'
import { GuestOnly, RequireAuth } from './auth/guards'
import { Layout } from './components/Layout'
import { AdminDashboard } from './pages/admin/AdminDashboard'
import { HomePage } from './pages/HomePage'
import { LoginPage } from './pages/LoginPage'
import { ProfilePage } from './pages/ProfilePage'
import { RegisterPage } from './pages/RegisterPage'
import { TicketListPage } from './pages/TicketListPage'
import { TicketNewPage } from './pages/TicketNewPage'
import { TicketPage } from './pages/TicketPage'

// Главная: администратора сразу отправляем в его панель.
function Home() {
  const { user } = useAuth()
  return user?.role === 'admin' ? <Navigate to="/admin" replace /> : <HomePage />
}

function NotFound() {
  return (
    <div className="card empty">
      <h1>Страница не найдена</h1>
      <Link to="/">На главную</Link>
    </div>
  )
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route element={<Layout />}>
            <Route element={<GuestOnly />}>
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
            </Route>

            <Route element={<RequireAuth />}>
              <Route path="/" element={<Home />} />
              <Route path="/profile" element={<ProfilePage />} />
            </Route>

            <Route element={<RequireAuth role="user" />}>
              <Route path="/tickets" element={<TicketListPage />} />
              <Route path="/tickets/new" element={<TicketNewPage />} />
              <Route path="/tickets/:id" element={<TicketPage />} />
            </Route>

            <Route element={<RequireAuth role="admin" />}>
              <Route path="/admin" element={<AdminDashboard />} />
              <Route path="/admin/tickets" element={<TicketListPage admin />} />
              <Route path="/admin/tickets/:id" element={<TicketPage admin />} />
            </Route>

            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}
