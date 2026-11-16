import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import * as api from '../api'
import { TicketFilters } from '../components/TicketFilters'
import { TicketTable } from '../components/TicketTable'
import { useCategories } from '../api/useCategories'
import { ErrorBox, Loading } from '../components/ui'

// Один компонент для «Мои заявки» (/tickets) и «Все заявки» (/admin/tickets).
export function TicketListPage({ admin = false }: { admin?: boolean }) {
  const [params] = useSearchParams()
  const [filter, setFilter] = useState<api.TicketFilter>(() => ({
    ...api.EMPTY_FILTER,
    status: (params.get('status') ?? '') as api.TicketFilter['status'],
    priority: (params.get('priority') ?? '') as api.TicketFilter['priority'],
  }))
  // Результат хранится вместе с фильтром, по которому он получен: пока они не совпадают — идёт загрузка.
  const [result, setResult] = useState<{ filter: api.TicketFilter; tickets: api.TicketRow[] } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const { categories, error: catError } = useCategories()
  const tickets = result?.tickets ?? null
  const loading = result?.filter !== filter

  useEffect(() => {
    let cancelled = false
    api
      .listTickets(filter)
      .then((t) => {
        if (!cancelled) {
          setResult({ filter, tickets: t })
          setError(null)
        }
      })
      .catch((e) => {
        if (!cancelled) setError(e instanceof api.ApiError ? e.message : 'Не удалось загрузить заявки')
      })
    return () => {
      cancelled = true
    }
  }, [filter])

  return (
    <>
      <div className="page-head">
        <div>
          <h1>{admin ? 'Все заявки' : 'Мои заявки'}</h1>
          {tickets && <p className="muted">Найдено: {tickets.length}</p>}
        </div>
        {!admin && (
          <Link to="/tickets/new" className="btn btn-primary">
            + Создать заявку
          </Link>
        )}
      </div>

      <ErrorBox message={error ?? catError} />
      <TicketFilters value={filter} categories={categories} onChange={setFilter} />

      <section className={`card card-flush${loading && tickets ? ' is-loading' : ''}`} aria-busy={loading}>
        {tickets ? (
          <TicketTable
            tickets={tickets}
            categories={categories}
            basePath={admin ? '/admin/tickets' : '/tickets'}
            showAuthor={admin}
          />
        ) : error ? null : (
          <Loading />
        )}
      </section>
    </>
  )
}
