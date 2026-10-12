import { useEffect, useState, type SubmitEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import * as api from '../api'
import { ErrorBox, Field, Input, Select, Textarea } from '../components/ui'
import { PRIORITIES, PRIORITY_LABELS, type Category, type Priority } from '../types'

export function TicketNewPage() {
  const navigate = useNavigate()
  const [categories, setCategories] = useState<Category[]>([])
  const [form, setForm] = useState({ title: '', description: '', categoryId: '', priority: 'medium' as Priority })
  const [fields, setFields] = useState<Record<string, string>>({})
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    api.listCategories().then(setCategories)
  }, [])

  async function onSubmit(e: SubmitEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const t = await api.createTicket({
        title: form.title,
        description: form.description,
        categoryId: Number(form.categoryId),
        priority: form.priority,
      })
      navigate(`/tickets/${t.id}`, { state: { created: true } })
    } catch (err) {
      if (err instanceof api.ApiError) {
        setFields(err.fields)
        if (Object.keys(err.fields).length === 0) setError(err.message)
      } else setError('Не удалось создать заявку')
      setBusy(false)
    }
  }

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Новая заявка</h1>
          <p className="muted">Опишите проблему как можно подробнее — так её решат быстрее.</p>
        </div>
      </div>

      <form className="card form-card" onSubmit={onSubmit} noValidate>
        <ErrorBox message={error} />
        <Field label="Название" error={fields.title} hint="Коротко, например: «Не печатает принтер в бухгалтерии»">
          <Input value={form.title} maxLength={200} onChange={(e) => setForm({ ...form, title: e.target.value })} />
        </Field>
        <Field label="Описание проблемы" error={fields.description}>
          <Textarea
            rows={6}
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            placeholder="Что произошло, когда, что уже пробовали сделать"
          />
        </Field>
        <div className="form-row">
          <Field label="Категория" error={fields.categoryId}>
            <Select value={form.categoryId} onChange={(e) => setForm({ ...form, categoryId: e.target.value })}>
              <option value="">Выберите…</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Приоритет">
            <Select
              value={form.priority}
              onChange={(e) => setForm({ ...form, priority: e.target.value as Priority })}
            >
              {PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {PRIORITY_LABELS[p]}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <p className="muted small">Номер заявки и дата создания будут присвоены автоматически.</p>
        <div className="form-actions">
          <button type="button" className="btn btn-ghost" onClick={() => navigate(-1)}>
            Отмена
          </button>
          <button className="btn btn-primary" disabled={busy}>
            {busy ? 'Отправка…' : 'Отправить заявку'}
          </button>
        </div>
      </form>
    </>
  )
}
