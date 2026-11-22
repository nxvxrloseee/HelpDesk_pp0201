import { useState, type SubmitEvent } from 'react'
import * as api from '../api'
import { useAuth } from '../auth/context'
import { ErrorBox, Field, Input } from '../components/ui'
import { formatDate } from '../format'

export function ProfilePage() {
  const { user, setUser } = useAuth()
  const u = user!

  const [form, setForm] = useState({ fullName: u.fullName, email: u.email, phone: u.phone ?? '' })
  const [fields, setFields] = useState<Record<string, string>>({})
  const [msg, setMsg] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const [pw, setPw] = useState({ oldPassword: '', newPassword: '', confirm: '' })
  const [pwFields, setPwFields] = useState<Record<string, string>>({})
  const [pwMsg, setPwMsg] = useState<string | null>(null)
  const [pwError, setPwError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [changingPassword, setChangingPassword] = useState(false)

  async function onSave(e: SubmitEvent) {
    e.preventDefault()
    setMsg(null)
    setError(null)
    setSaving(true)
    try {
      setUser(await api.updateProfile(form))
      setFields({})
      setMsg('Данные профиля сохранены')
    } catch (err) {
      if (err instanceof api.ApiError) {
        setFields(err.fields)
        if (Object.keys(err.fields).length === 0) setError(err.message)
      } else setError('Не удалось сохранить')
    } finally {
      setSaving(false)
    }
  }

  async function onPassword(e: SubmitEvent) {
    e.preventDefault()
    setPwMsg(null)
    setPwError(null)
    if (pw.newPassword !== pw.confirm) {
      setPwFields({ confirm: 'Пароли не совпадают' })
      return
    }
    setChangingPassword(true)
    try {
      await api.changePassword(pw.oldPassword, pw.newPassword)
      setPw({ oldPassword: '', newPassword: '', confirm: '' })
      setPwFields({})
      setPwMsg('Пароль изменён')
    } catch (err) {
      if (err instanceof api.ApiError) {
        setPwFields(err.fields)
        if (Object.keys(err.fields).length === 0) setPwError(err.message)
      } else setPwError('Не удалось изменить пароль')
    } finally {
      setChangingPassword(false)
    }
  }

  return (
    <>
      <div className="page-head">
        <div className="profile-head">
          <span className="avatar avatar-lg">{u.fullName.charAt(0)}</span>
          <div>
            <h1>{u.fullName}</h1>
            <p className="muted">
              {u.role === 'admin' ? 'Администратор' : 'Пользователь'} · с {formatDate(u.createdAt)}
            </p>
          </div>
        </div>
      </div>

      <div className="grid-2">
        <form className="card" onSubmit={onSave} noValidate>
          <h2>Личные данные</h2>
          {msg && <div className="alert alert-success">{msg}</div>}
          <ErrorBox message={error} />
          <Field label="Имя и фамилия" error={fields.fullName}>
            <Input value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} />
          </Field>
          <Field label="Email" error={fields.email}>
            <Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </Field>
          <Field label="Телефон" hint="Необязательно" error={fields.phone}>
            <Input
              type="tel"
              value={form.phone}
              placeholder="+7 900 000-00-00"
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
            />
          </Field>
          <div className="form-actions">
            <button className="btn btn-primary" disabled={saving}>{saving ? 'Сохранение…' : 'Сохранить'}</button>
          </div>
        </form>

        <form className="card" onSubmit={onPassword} noValidate>
          <h2>Смена пароля</h2>
          <ErrorBox message={pwError} />
          {pwMsg && <div className="alert alert-success">{pwMsg}</div>}
          <Field label="Текущий пароль" error={pwFields.oldPassword}>
            <Input
              type="password"
              autoComplete="current-password"
              value={pw.oldPassword}
              onChange={(e) => setPw({ ...pw, oldPassword: e.target.value })}
            />
          </Field>
          <Field label="Новый пароль" error={pwFields.newPassword} hint="Не короче 8 символов, буквы и цифры">
            <Input
              type="password"
              autoComplete="new-password"
              value={pw.newPassword}
              onChange={(e) => setPw({ ...pw, newPassword: e.target.value })}
            />
          </Field>
          <Field label="Повторите новый пароль" error={pwFields.confirm}>
            <Input
              type="password"
              autoComplete="new-password"
              value={pw.confirm}
              onChange={(e) => setPw({ ...pw, confirm: e.target.value })}
            />
          </Field>
          <div className="form-actions">
            <button className="btn btn-primary" disabled={changingPassword}>{changingPassword ? 'Сохранение…' : 'Изменить пароль'}</button>
          </div>
        </form>
      </div>
    </>
  )
}
