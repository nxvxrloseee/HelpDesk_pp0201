import { useEffect, useState, useCallback } from 'react'
import { Link } from 'react-router-dom'
import * as api from '../../api'
import { TicketTable } from '../../components/TicketTable'
import { useCategories } from '../../api/useCategories'
import { ErrorBox, Loading } from '../../components/ui'

export function AdminDashboard() {
  const [stats, setStats] = useState<api.Stats | null>(null)
  const [fresh, setFresh] = useState<api.TicketRow[]>([])
  const [error, setError] = useState<string | null>(null)
  const { categories, error: catError } = useCategories()

  const [busy, setBusy] = useState(false)
  const [updated, setUpdated] = useState<Date | null>(null)
  const load = useCallback(() => {
    return Promise.all([api.getStats(), api.listTickets({ status: 'new' })])
      .then(([s, t]) => {
        setStats(s)
        setFresh(t)
        setUpdated(new Date())
        setError(null)
      })
      .catch((e) => setError(e instanceof api.ApiError ? e.message : 'Не удалось загрузить сводку'))
  }, [])
  useEffect(() => { void load() }, [load])
  async function refresh() {
    setBusy(true)
    await load()
    setBusy(false)
  }

  if (!stats) return error ? <div className="card"><ErrorBox message={error} /><button className="btn btn-primary" disabled={busy} onClick={refresh}>Повторить</button></div> : <Loading />

  const tiles = [
    { label: 'Всего заявок', value: stats.total, query: '' },
    { label: 'Новые', query: 'status=new', value: stats.new, accent: stats.new > 0 },
    { label: 'В работе', query: 'status=in_progress', value: stats.inProgress },
    { label: 'Выполненные', query: 'status=done', value: stats.done },
    { label: 'Закрытые', query: 'status=closed', value: stats.closed },
    { label: 'Высокий приоритет', query: 'priority=high', value: stats.high },
    { label: 'Критический приоритет', query: 'priority=critical', value: stats.critical, danger: stats.critical > 0 },
  ]

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Панель администратора</h1>
          <p className="muted">Сводка по обращениям пользователей.</p>
          {updated && <p className="muted small" role="status">Обновлено: {updated.toLocaleTimeString('ru-RU')}</p>}
        </div>
        <div className="form-actions"><button className="btn btn-ghost" disabled={busy} onClick={refresh}>{busy ? 'Обновление…' : 'Обновить'}</button><Link to="/admin/tickets" className="btn btn-primary">Все заявки</Link></div>
      </div>

      <ErrorBox message={error ?? catError} />

      <div className="stats stats-7">
        {tiles.map((t) => (
          <Link to={`/admin/tickets${t.query ? `?${t.query}` : ''}`} key={t.label} className={`stat stat-link${t.accent ? ' stat-accent' : ''}${t.danger ? ' stat-danger' : ''}`}>
            <span className="stat-value">{t.value}</span>
            <span className="stat-label">{t.label}</span>
          </Link>
        ))}
      </div>

      <p className="muted small">Нажмите на показатель, чтобы открыть заявки. Приоритеты учитываются во всех статусах.</p>
      <section className="card">
        <div className="card-head">
          <h2>Новые заявки</h2>
          <Link to="/admin/tickets">Все заявки →</Link>
        </div>
        <TicketTable
          tickets={fresh}
          categories={categories}
          basePath="/admin/tickets"
          showAuthor
          emptyText="Новых заявок нет"
        />
      </section>
    </>
  )
}
