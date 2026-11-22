import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import * as api from '../api'
import { TicketFilters } from '../components/TicketFilters'
import { TicketTable } from '../components/TicketTable'
import { useCategories } from '../api/useCategories'
import { ErrorBox, Loading } from '../components/ui'

// Один компонент для «Мои заявки» (/tickets) и «Все заявки» (/admin/tickets).
export function TicketListPage({ admin = false }: { admin?: boolean }) {
  const [params, setParams] = useSearchParams()
  const filter = useMemo<api.TicketFilter>(() => ({
    q: params.get('q') ?? '',
    status: (params.get('status') ?? '') as api.TicketFilter['status'],
    priority: (params.get('priority') ?? '') as api.TicketFilter['priority'],
    categoryId: params.get('category') ? Number(params.get('category')) : '',
    sort: (params.get('sort') ?? 'created_desc') as api.TicketFilter['sort'],
  }), [params])
  function setFilter(next: api.TicketFilter) {
    const q = new URLSearchParams()
    if (next.q) q.set('q', next.q)
    if (next.status) q.set('status', next.status)
    if (next.priority) q.set('priority', next.priority)
    if (next.categoryId) q.set('category', String(next.categoryId))
    if (next.sort && next.sort !== 'created_desc') q.set('sort', next.sort)
    setParams(q, { replace: true })
  }
  const [result, setResult] = useState<{
    filter: api.TicketFilter; tickets: api.TicketRow[]; error: string | null
  } | null>(null)
  const { categories, error: catError } = useCategories()
  const tickets = result?.tickets ?? null
  const error = result?.filter === filter ? result.error : null
  const loading = result?.filter !== filter

  useEffect(() => {
    let cancelled = false
    api
      .listTickets(filter)
      .then((t) => {
        if (!cancelled) {
          setResult({ filter, tickets: t, error: null })
        }
      })
      .catch((e) => {
        if (!cancelled) setResult({ filter, tickets: [], error: e instanceof api.ApiError ? e.message : 'Не удалось загрузить заявки' })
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
          {tickets && !error && <p className="muted">Найдено: {tickets.length}</p>}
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
        {error ? null : tickets ? (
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
