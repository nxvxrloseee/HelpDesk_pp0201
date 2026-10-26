import { useState, type SubmitEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { ApiError, resetMockData } from '../api'
import { useAuth } from '../auth/context'
import { ErrorBox, Field, Input } from '../components/ui'

const DEMO = [
  { label: 'Пользователь', email: 'user@helpdesk.local' },
  { label: 'Администратор', email: 'admin@helpdesk.local' },
]

export function LoginPage() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const from = (useLocation().state as { from?: string } | null)?.from
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function onSubmit(e: SubmitEvent) {
    e.preventDefault()
    if (!email.trim() || !password) {
      setError('Введите email и пароль')
      return
    }
    setBusy(true)
    setError(null)
    try {
      const u = await login(email, password)
      navigate(from ?? (u.role === 'admin' ? '/admin' : '/'), { replace: true })
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Не удалось войти')
      setBusy(false)
    }
  }

  return (
    <div className="auth-page">
      <form className="card auth-card" onSubmit={onSubmit} noValidate>
        <h1>Вход</h1>
        <p className="muted">Войдите, чтобы создавать заявки и следить за их статусом.</p>
        <ErrorBox message={error} />
        <Field label="Email">
          <Input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} autoFocus />
        </Field>
        <Field label="Пароль">
          <Input
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </Field>
        <button className="btn btn-primary btn-block" disabled={busy}>
          {busy ? 'Вход…' : 'Войти'}
        </button>
        <p className="auth-switch">
          Нет аккаунта? <Link to="/register">Зарегистрироваться</Link>
        </p>
      </form>

      <div className="demo-box">
        <strong>Тестовые аккаунты</strong> (пароль <code>password123</code>):
        <div className="demo-buttons">
          {DEMO.map((d) => (
            <button
              key={d.email}
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => {
                setEmail(d.email)
                setPassword('password123')
              }}
            >
              {d.label}
            </button>
          ))}
          <button type="button" className="btn btn-ghost btn-sm" onClick={resetMockData}>
            Сбросить тестовую переписку
          </button>
        </div>
      </div>
    </div>
  )
}
