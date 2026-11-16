import { useCallback, useEffect, useState, type SubmitEvent } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import * as api from '../api'
import { useCategories } from '../api/useCategories'
import { useAuth } from '../auth/context'
import { ErrorBox, Loading, PriorityBadge, Select, StatusBadge, Textarea } from '../components/ui'
import { formatDate, formatDateTime, ticketNo } from '../format'
import {
  PRIORITIES,
  PRIORITY_LABELS,
  STATUSES,
  STATUS_LABELS,
  type Priority,
  type Status,
  type Ticket,
  type User,
} from '../types'

// /tickets/:id для пользователя и /admin/tickets/:id для администратора.
export function TicketPage({ admin = false }: { admin?: boolean }) {
  const id = Number(useParams().id)
  const { user } = useAuth()
  const justCreated = (useLocation().state as { created?: boolean } | null)?.created

  const [ticket, setTicket] = useState<Ticket | null>(null)
  const [author, setAuthor] = useState<(User & { ticketCount?: number }) | null>(null)
  const [comments, setComments] = useState<api.CommentView[]>([])
  const { categories } = useCategories()
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState<string | null>(null)

  const [body, setBody] = useState('')
  const [sending, setSending] = useState(false)
  const [commentError, setCommentError] = useState<string | null>(null)

  const loadComments = useCallback(() => api.listComments(id).then(setComments), [id])

  useEffect(() => {
    api
      .getTicket(id)
      .then(async ({ ticket, author }) => {
        setTicket(ticket)
        setAuthor(admin ? await api.getUser(author.id) : author)
      })
      .catch((e) => setError(e instanceof api.ApiError ? e.message : 'Не удалось загрузить заявку'))
    loadComments().catch((e) => setCommentError(e instanceof api.ApiError ? e.message : 'Не удалось загрузить переписку'))
  }, [id, admin, loadComments])

  // Поля управления «контролируемые»: пока сервер не подтвердил изменение, в них остаётся прежнее значение,
  // поэтому при ошибке ничего откатывать не нужно.
  async function change(patch: { status?: Status; priority?: Priority }) {
    setSaving(true)
    setError(null)
    setSaved(null)
    try {
      setTicket(await api.updateTicket(id, patch))
      setSaved(
        patch.status === 'closed'
          ? 'Заявка закрыта'
          : patch.status
            ? `Статус: ${STATUS_LABELS[patch.status]}`
            : `Приоритет: ${PRIORITY_LABELS[patch.priority!]}`,
      )
    } catch (e) {
      setError(e instanceof api.ApiError ? e.message : 'Не удалось сохранить')
    } finally {
      setSaving(false)
    }
  }

  async function onComment(e: SubmitEvent) {
    e.preventDefault()
    if (!body.trim()) {
      setCommentError('Введите текст сообщения')
      return
    }
    setSending(true)
    setCommentError(null)
    try {
      await api.addComment(id, body)
      setBody('')
      await loadComments()
      const latest = await api.getTicket(id)
      setTicket(latest.ticket)
    } catch (err) {
      setCommentError(err instanceof api.ApiError ? err.message : 'Не удалось отправить')
    } finally {
      setSending(false)
    }
  }

  if (error && !ticket) {
    return (
      <div className="card">
        <ErrorBox message={error} />
        <Link to={admin ? '/admin/tickets' : '/tickets'}>← К списку заявок</Link>
      </div>
    )
  }
  if (!ticket || !author) return <Loading />

  const category = categories.find((c) => c.id === ticket.categoryId)?.name ?? '—'
  const closed = ticket.status === 'closed'

  return (
    <>
      <Link to={admin ? '/admin/tickets' : '/tickets'} className="back-link">
        ← {admin ? 'Все заявки' : 'Мои заявки'}
      </Link>

      {justCreated && <div className="alert alert-success">Заявка {ticketNo(ticket.id)} создана. Мы сообщим, когда её примут в работу.</div>}
      <ErrorBox message={error} />

      <div className="ticket-layout">
        <div className="ticket-main">
          <section className="card">
            <div className="ticket-title">
              <span className="muted mono">{ticketNo(ticket.id)}</span>
              <h1>{ticket.title}</h1>
            </div>
            <div className="ticket-badges">
              <StatusBadge status={ticket.status} />
              <PriorityBadge priority={ticket.priority} />
              <span className="badge badge-plain">{category}</span>
            </div>
            <p className="ticket-description">{ticket.description}</p>
            <dl className="meta">
              <div>
                <dt>Создана</dt>
                <dd>{formatDateTime(ticket.createdAt)}</dd>
              </div>
              <div>
                <dt>Обновлена</dt>
                <dd>{formatDateTime(ticket.updatedAt)}</dd>
              </div>
              {ticket.closedAt && (
                <div>
                  <dt>Закрыта</dt>
                  <dd>{formatDateTime(ticket.closedAt)}</dd>
                </div>
              )}
            </dl>
          </section>

          <section className="card">
            <h2>Переписка</h2>
            <ErrorBox message={commentError} />
            {comments.length === 0 ? (
              <p className="muted">Сообщений пока нет.</p>
            ) : (
              <ol className="thread">
                {comments.map((c) => (
                  <li
                    key={c.id}
                    className={`message${c.author.role === 'admin' ? ' message-admin' : ''}${
                      c.author.id === user?.id ? ' message-own' : ''
                    }`}
                  >
                    <div className="message-head">
                      <span className="message-author">{c.author.fullName}</span>
                      <span className="role-tag">{c.author.role === 'admin' ? 'поддержка' : 'пользователь'}</span>
                      <time className="muted" dateTime={c.createdAt}>
                        {formatDateTime(c.createdAt)}
                      </time>
                    </div>
                    <p>{c.body}</p>
                  </li>
                ))}
              </ol>
            )}

            {closed ? (
              <p className="muted">Заявка закрыта — новые сообщения недоступны.</p>
            ) : (
              <form className="comment-form" onSubmit={onComment} noValidate>
                <Textarea
                  rows={3}
                  placeholder={admin ? 'Ответ пользователю…' : 'Ваше сообщение…'}
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                />
                <div className="form-actions">
                  <button className="btn btn-primary" disabled={sending}>
                    {sending ? 'Отправка…' : 'Отправить'}
                  </button>
                </div>
              </form>
            )}
          </section>
        </div>

        <aside className="ticket-side">
          {admin && (
            <section className="card">
              <h2>Управление</h2>
              <label className="field">
                <span className="field-label">Статус</span>
                <Select
                  value={ticket.status}
                  disabled={saving}
                  onChange={(e) => change({ status: e.target.value as Status })}
                >
                  {STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {STATUS_LABELS[s]}
                    </option>
                  ))}
                </Select>
              </label>
              <label className="field">
                <span className="field-label">Приоритет</span>
                <Select
                  value={ticket.priority}
                  disabled={saving}
                  onChange={(e) => change({ priority: e.target.value as Priority })}
                >
                  {PRIORITIES.map((p) => (
                    <option key={p} value={p}>
                      {PRIORITY_LABELS[p]}
                    </option>
                  ))}
                </Select>
              </label>
              {ticket.status === 'done' && (
                <button
                  className="btn btn-primary btn-block"
                  disabled={saving}
                  onClick={() => change({ status: 'closed' })}
                >
                  Закрыть заявку
                </button>
              )}
              <p className="muted small" role="status">
                {saving ? 'Сохранение…' : saved ? `✓ ${saved}` : '\u00a0'}
              </p>
            </section>
          )}

          <section className="card">
            <h2>{admin ? 'Пользователь' : 'Автор'}</h2>
            <dl className="meta meta-column">
              <div>
                <dt>Имя</dt>
                <dd>{author.fullName}</dd>
              </div>
              <div>
                <dt>Email</dt>
                <dd>{author.email}</dd>
              </div>
              {admin && (
                <>
                  <div>
                    <dt>Телефон</dt>
                    <dd>{author.phone ?? '—'}</dd>
                  </div>
                  <div>
                    <dt>Зарегистрирован</dt>
                    <dd>{formatDate(author.createdAt)}</dd>
                  </div>
                  <div>
                    <dt>Всего заявок</dt>
                    <dd>{author.ticketCount}</dd>
                  </div>
                </>
              )}
            </dl>
          </section>
        </aside>
      </div>
    </>
  )
}
