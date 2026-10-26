import { useEffect, useState } from 'react'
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

  useEffect(() => {
    Promise.all([api.getStats(), api.listTickets({ status: 'new' })])
      .then(([s, t]) => {
        setStats(s)
        setFresh(t)
      })
      .catch((e) => setError(e instanceof api.ApiError ? e.message : 'Не удалось загрузить заявки'))
  }, [])

  if (error) return <ErrorBox message={error} />
  if (!stats) return <Loading />

  const tiles = [
    { label: 'Всего заявок', value: stats.total },
    { label: 'Новые', value: stats.new, accent: stats.new > 0 },
    { label: 'В работе', value: stats.inProgress },
    { label: 'Выполненные', value: stats.done },
    { label: 'Закрытые', value: stats.closed },
    { label: 'Высокий приоритет', value: stats.high },
    { label: 'Критический приоритет', value: stats.critical, danger: stats.critical > 0 },
  ]

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Панель администратора</h1>
          <p className="muted">Сводка по обращениям пользователей.</p>
        </div>
        <Link to="/admin/tickets" className="btn btn-primary">
          Все заявки
        </Link>
      </div>

      <ErrorBox message={catError} />

      <div className="stats stats-7">
        {tiles.map((t) => (
          <div key={t.label} className={`stat${t.accent ? ' stat-accent' : ''}${t.danger ? ' stat-danger' : ''}`}>
            <span className="stat-value">{t.value}</span>
            <span className="stat-label">{t.label}</span>
          </div>
        ))}
      </div>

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
