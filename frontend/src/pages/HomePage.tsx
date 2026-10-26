import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import * as api from '../api'
import { useAuth } from '../auth/context'
import { TicketTable } from '../components/TicketTable'
import { ErrorBox, Loading } from '../components/ui'
import { useCategories } from '../api/useCategories'

export function HomePage() {
  const { user } = useAuth()
  const [tickets, setTickets] = useState<api.TicketRow[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const { categories, error: catError } = useCategories()

  useEffect(() => {
    api
      .listTickets()
      .then(setTickets)
      .catch((e) => setError(e instanceof api.ApiError ? e.message : 'Не удалось загрузить заявки'))
  }, [])

  if (error) return <ErrorBox message={error} />
  if (!tickets) return <Loading />

  const open = tickets.filter((t) => t.status !== 'done' && t.status !== 'closed').length
  const waiting = tickets.filter((t) => t.status === 'waiting').length
  const resolved = tickets.length - open

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Здравствуйте, {user!.fullName.split(' ')[0]}!</h1>
          <p className="muted">Здесь собраны ваши обращения в службу поддержки.</p>
        </div>
        <Link to="/tickets/new" className="btn btn-primary">
          + Создать заявку
        </Link>
      </div>

      <ErrorBox message={catError} />

      <div className="stats">
        <div className="stat">
          <span className="stat-value">{tickets.length}</span>
          <span className="stat-label">Всего заявок</span>
        </div>
        <div className="stat">
          <span className="stat-value">{open}</span>
          <span className="stat-label">В обработке</span>
        </div>
        <div className={`stat${waiting ? ' stat-accent' : ''}`}>
          <span className="stat-value">{waiting}</span>
          <span className="stat-label">Ждут вашего ответа</span>
        </div>
        <div className="stat">
          <span className="stat-value">{resolved}</span>
          <span className="stat-label">Решено</span>
        </div>
      </div>

      <section className="card">
        <div className="card-head">
          <h2>Последние заявки</h2>
          <Link to="/tickets">Все мои заявки →</Link>
        </div>
        <TicketTable
          tickets={tickets.slice(0, 5)}
          categories={categories}
          basePath="/tickets"
          emptyText="У вас пока нет заявок. Создайте первую, если возникла проблема."
        />
      </section>
    </>
  )
}
