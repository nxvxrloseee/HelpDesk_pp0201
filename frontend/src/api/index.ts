// Слой доступа к данным. Сигнатуры повторяют REST API из docs/design.md (раздел 7).
//
// Разработка инкрементная (docs/design.md, раздел 9), поэтому сейчас здесь две части:
//   • через Go-сервер: аккаунты и профиль (инкремент 1, неделя 4), создание и просмотр заявок (инкремент 2,
//     неделя 5), смена статуса и приоритета администратором (инкремент 3, неделя 6);
//   • переписка работает через сервер (инкремент 4, неделя 7);
//     поиск и статистика пока считаются здесь по списку с сервера (инкременты 5–6). Страницы при этом не меняются.

import type { Category, Comment, Priority, Role, Status, Ticket, User } from '../types'

export class ApiError extends Error {
  status: number
  fields: Record<string, string>

  constructor(status: number, message: string, fields: Record<string, string> = {}) {
    super(message)
    this.status = status
    this.fields = fields
  }
}

// ───── Запросы к Go-серверу ─────

const SERVER_DOWN = 'Сервер недоступен. Проверьте, что backend запущен.'

// request отправляет запрос в /api (Vite проксирует его на Go-сервер) и превращает
// JSON-ошибку сервера {"error", "fields"} в ApiError. Cookie сессии браузер отправляет сам.
async function request<T>(path: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  const { json, ...rest } = init ?? {}
  let res: Response
  try {
    res = await fetch(path, {
      ...rest,
      headers: json === undefined ? rest.headers : { 'Content-Type': 'application/json', ...rest.headers },
      body: json === undefined ? rest.body : JSON.stringify(json),
    })
  } catch {
    throw new ApiError(0, SERVER_DOWN)
  }
  const body = res.headers.get('Content-Type')?.includes('application/json') ? await res.json() : null
  if (!res.ok) {
    if (res.status >= 500 && !body) throw new ApiError(res.status, SERVER_DOWN)
    throw new ApiError(res.status, body?.error ?? `Ошибка ${res.status}`, body?.fields ?? {})
  }
  return body as T
}

// Текущий пользователь нужен клиентскому расчёту статистики и интерфейсу.
// Его сообщает сервер при входе/регистрации/проверке сессии.
let sessionUser: User | null = null

// ───── Аккаунты и профиль (сервер) ─────

export async function login(email: string, password: string): Promise<User> {
  sessionUser = await request<User>('/api/auth/login', { method: 'POST', json: { email, password } })
  return sessionUser
}

export async function register(input: { fullName: string; email: string; password: string }): Promise<User> {
  sessionUser = await request<User>('/api/auth/register', { method: 'POST', json: input })
  return sessionUser
}

export async function logout(): Promise<void> {
  await request<null>('/api/auth/logout', { method: 'POST' })
  sessionUser = null
}

// me возвращает null, если вход не выполнен (401) — это нормальное состояние, а не ошибка.
export async function me(): Promise<User | null> {
  try {
    sessionUser = await request<User>('/api/me')
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) sessionUser = null
    else throw e
  }
  return sessionUser
}

export async function updateProfile(input: { fullName: string; email: string; phone: string }): Promise<User> {
  sessionUser = await request<User>('/api/me', { method: 'PATCH', json: input })
  return sessionUser
}

export async function changePassword(oldPassword: string, newPassword: string): Promise<void> {
  await request<null>('/api/me/password', { method: 'PUT', json: { oldPassword, newPassword } })
}

export function listCategories(): Promise<Category[]> {
  return request<Category[]>('/api/categories')
}

export function getUser(id: number): Promise<User & { ticketCount: number }> {
  return request<User & { ticketCount: number }>(`/api/admin/users/${id}`)
}

// ───── Заявки (сервер) ─────

export interface TicketFilter {
  q?: string // название или номер (#12 / 12)
  status?: Status | ''
  categoryId?: number | ''
  priority?: Priority | ''
  sort?: 'created_desc' | 'created_asc'
}

export const EMPTY_FILTER: TicketFilter = { q: '', status: '', categoryId: '', priority: '', sort: 'created_desc' }

export type TicketRow = Ticket & { authorName: string }

// listTickets: сервер отдаёт свои заявки пользователю и все — администратору, новые сверху.
// Поиск и фильтры пока применяются здесь, к полученному списку; на сервер они переедут в инкременте 5 (неделя 8).
export async function listTickets(f: TicketFilter = {}): Promise<TicketRow[]> {
  let list = await request<TicketRow[]>('/api/tickets')

  const q = f.q?.trim().toLowerCase()
  if (q) {
    const num = /^#?\d+$/.test(q) ? Number(q.replace('#', '')) : null
    list = list.filter((t) => t.id === num || t.title.toLowerCase().includes(q))
  }
  if (f.status) list = list.filter((t) => t.status === f.status)
  if (f.categoryId) list = list.filter((t) => t.categoryId === f.categoryId)
  if (f.priority) list = list.filter((t) => t.priority === f.priority)
  if (f.sort === 'created_asc') list.reverse()
  return list
}

export function getTicket(id: number): Promise<{ ticket: Ticket; author: User }> {
  return request<{ ticket: Ticket; author: User }>(`/api/tickets/${id}`)
}

export function createTicket(input: {
  title: string
  description: string
  categoryId: number
  priority: Priority
}): Promise<Ticket> {
  return request<Ticket>('/api/tickets', { method: 'POST', json: input })
}

// updateTicket — только для администратора: статус и/или приоритет. Закрытие — это статус 'closed',
// дату закрытия ставит сервер.
export function updateTicket(id: number, patch: { status?: Status; priority?: Priority }): Promise<Ticket> {
  return request<Ticket>(`/api/tickets/${id}`, { method: 'PATCH', json: patch })
}

export interface CommentView extends Comment {
  author: { id: number; fullName: string; role: Role }
}

export function listComments(ticketId: number): Promise<CommentView[]> {
  return request<CommentView[]>(`/api/tickets/${ticketId}/comments`)
}

export async function addComment(ticketId: number, body: string): Promise<void> {
  await request<CommentView>(`/api/tickets/${ticketId}/comments`, { method: 'POST', json: { body } })
}

export interface Stats {
  total: number
  new: number
  inProgress: number
  done: number
  closed: number
  high: number
  critical: number
}

// Статистика пока считается здесь по списку всех заявок с сервера (сервер её посчитает в инкременте 6, неделя 9).
export async function getStats(): Promise<Stats> {
  if (sessionUser?.role !== 'admin') throw new ApiError(403, 'Доступно только администратору')
  const t = await listTickets()
  const count = (p: (x: Ticket) => boolean) => t.filter(p).length
  return {
    total: t.length,
    new: count((x) => x.status === 'new'),
    inProgress: count((x) => x.status === 'in_progress'),
    done: count((x) => x.status === 'done'),
    closed: count((x) => x.status === 'closed'),
    high: count((x) => x.priority === 'high'),
    critical: count((x) => x.priority === 'critical'),
  }
}
