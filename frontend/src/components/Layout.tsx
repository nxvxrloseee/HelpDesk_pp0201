import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/context'

export function Layout() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!menuOpen) return
    const close = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenuOpen(false)
    }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [menuOpen])

  async function onLogout() {
    await logout()
    navigate('/login')
  }

  const links: { to: string; label: string; end: boolean; also?: RegExp }[] =
    user?.role === 'admin'
      ? [
          { to: '/admin', label: 'Панель', end: true },
          { to: '/admin/tickets', label: 'Все заявки', end: false },
        ]
      : user
        ? [
            { to: '/', label: 'Главная', end: true },
            { to: '/tickets', label: 'Мои заявки', end: true, also: /^\/tickets\/\d+$/ },
            { to: '/tickets/new', label: 'Создать заявку', end: true },
          ]
        : []

  return (
    <div className="app">
      <header className="topbar">
        <div className="topbar-inner">
          <Link to={user?.role === 'admin' ? '/admin' : '/'} className="logo">
            <span className="logo-mark" aria-hidden>
              HD
            </span>
            HelpDesk
          </Link>

          <nav className="nav">
            {links.map((l) => (
              <NavLink
                key={l.to}
                to={l.to}
                end={l.end}
                className={({ isActive }) => (isActive || l.also?.test(pathname) ? 'active' : '')}
              >
                {l.label}
              </NavLink>
            ))}
          </nav>

          <div className="topbar-right">
            {user ? (
              <div className="user-menu" ref={menuRef}>
                <button className="user-button" onClick={() => setMenuOpen((v) => !v)} aria-expanded={menuOpen}>
                  <span className="avatar">{user.fullName.charAt(0)}</span>
                  <span className="user-name">{user.fullName}</span>
                  {user.role === 'admin' && <span className="role-tag">админ</span>}
                </button>
                {menuOpen && (
                  <div className="dropdown">
                    <Link to="/profile" onClick={() => setMenuOpen(false)}>
                      Профиль
                    </Link>
                    <button onClick={onLogout}>Выйти</button>
                  </div>
                )}
              </div>
            ) : (
              <nav className="nav">
                <NavLink to="/login">Вход</NavLink>
                <NavLink to="/register">Регистрация</NavLink>
              </nav>
            )}
          </div>
        </div>
      </header>

      <main className="container">
        <Outlet />
      </main>
    </div>
  )
}
