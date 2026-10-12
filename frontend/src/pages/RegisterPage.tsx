import { useState, type SubmitEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ApiError } from '../api'
import { useAuth } from '../auth/context'
import { ErrorBox, Field, Input } from '../components/ui'

export function RegisterPage() {
  const { register } = useAuth()
  const navigate = useNavigate()
  const [form, setForm] = useState({ fullName: '', email: '', password: '', confirm: '' })
  const [fields, setFields] = useState<Record<string, string>>({})
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value })

  async function onSubmit(e: SubmitEvent) {
    e.preventDefault()
    setError(null)
    if (form.password !== form.confirm) {
      setFields({ confirm: 'Пароли не совпадают' })
      return
    }
    setBusy(true)
    try {
      await register({ fullName: form.fullName, email: form.email, password: form.password })
      navigate('/', { replace: true })
    } catch (err) {
      if (err instanceof ApiError) {
        setFields(err.fields)
        if (Object.keys(err.fields).length === 0) setError(err.message)
      } else setError('Не удалось зарегистрироваться')
      setBusy(false)
    }
  }

  return (
    <div className="auth-page">
      <form className="card auth-card" onSubmit={onSubmit} noValidate>
        <h1>Регистрация</h1>
        <p className="muted">Создайте аккаунт, чтобы отправлять обращения в поддержку.</p>
        <ErrorBox message={error} />
        <Field label="Имя и фамилия" error={fields.fullName}>
          <Input autoComplete="name" value={form.fullName} onChange={set('fullName')} autoFocus />
        </Field>
        <Field label="Email" error={fields.email}>
          <Input type="email" autoComplete="email" value={form.email} onChange={set('email')} />
        </Field>
        <Field label="Пароль" error={fields.password} hint="Не короче 8 символов, буквы и цифры">
          <Input type="password" autoComplete="new-password" value={form.password} onChange={set('password')} />
        </Field>
        <Field label="Повторите пароль" error={fields.confirm}>
          <Input type="password" autoComplete="new-password" value={form.confirm} onChange={set('confirm')} />
        </Field>
        <button className="btn btn-primary btn-block" disabled={busy}>
          {busy ? 'Создание…' : 'Зарегистрироваться'}
        </button>
        <p className="auth-switch">
          Уже есть аккаунт? <Link to="/login">Войти</Link>
        </p>
      </form>
    </div>
  )
}
