// Слой доступа к данным. Сигнатуры повторяют REST API из docs/design.md (раздел 7).
//
// Разработка инкрементная (docs/design.md, раздел 9), поэтому сейчас здесь две части:
//   • через Go-сервер: аккаунты и профиль (инкремент 1, неделя 4), создание и просмотр заявок (инкремент 2, неделя 5);
//   • на тестовых данных (mockData + localStorage): переписка, смена статуса и приоритета, статистика —
//     переедут на сервер в инкрементах 3–6. Страницы при этом не меняются.

import type { Category, Comment, Priority, Role, Status, Ticket, User } from '../types'
import { mockComments, mockUsers } from './mockData'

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

// Текущий пользователь нужен функциям на тестовых данных (кто автор комментария, админ ли он).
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
  let list = (await request<TicketRow[]>('/api/tickets')).map(withOverride)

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

export async function getTicket(id: number): Promise<{ ticket: Ticket; author: User }> {
  const r = await request<{ ticket: Ticket; author: User }>(`/api/tickets/${id}`)
  return { ...r, ticket: withOverride(r.ticket) }
}

export function createTicket(input: {
  title: string
  description: string
  categoryId: number
  priority: Priority
}): Promise<Ticket> {
  return request<Ticket>('/api/tickets', { method: 'POST', json: input })
}

// ───── Тестовые данные (переписка, смена статуса, статистика) ─────
//
// Заявки уже в БД, поэтому здесь хранится только то, что сервер ещё не умеет:
//   • overrides — статус и приоритет, изменённые администратором (до инкремента 3, неделя 6);
//   • comments — переписка (до инкремента 4, неделя 7). Демо-переписка привязана к номерам
//     демо-заявок 1–18, которые сервер создаёт при первом запуске (backend/internal/tickets/seed.go).

type Override = Pick<Ticket, 'status' | 'priority' | 'closedAt' | 'updatedAt'>

interface DB {
  users: User[] // справочник имён авторов комментариев; совпадает с демо-пользователями в БД (id 1–5)
  comments: Comment[]
  overrides: Record<number, Partial<Override>>
}

const DB_KEY = 'helpdesk-mock-db-v3'

function load(): DB {
  try {
    // Прежние версии тестовых данных (с заявками в браузере) больше не нужны.
    for (const k of ['helpdesk-mock-db-v1', 'helpdesk-mock-db-v2', 'helpdesk-session']) localStorage.removeItem(k)
    const raw = localStorage.getItem(DB_KEY)
    if (raw) return JSON.parse(raw) as DB
  } catch {
    // нет доступа к localStorage или испорченные данные — начинаем с тестовых
  }
  return structuredClone({ users: mockUsers, comments: mockComments, overrides: {} })
}

const db = load()

function save() {
  try {
    localStorage.setItem(DB_KEY, JSON.stringify(db))
  } catch {
    // данные останутся только до перезагрузки страницы
  }
}

// Имитация сетевой задержки, чтобы были видны состояния загрузки.
const delay = (ms = 150) => new Promise((r) => setTimeout(r, ms))

const nextId = (items: { id: number }[]) => items.reduce((m, x) => Math.max(m, x.id), 0) + 1

const now = () => new Date().toISOString()

function withOverride<T extends Ticket>(t: T): T {
  return { ...t, ...db.overrides[t.id] }
}

function currentUser(): User {
  if (!sessionUser) throw new ApiError(401, 'Требуется вход в систему')
  return sessionUser
}

// Автор комментария по id: из справочника демо-пользователей, сам вошедший пользователь или заглушка.
function userById(id: number): User {
  return (
    db.users.find((u) => u.id === id) ??
    (sessionUser?.id === id
      ? sessionUser
      : { id, email: '—', fullName: `Пользователь #${id}`, phone: null, role: 'user', createdAt: now() })
  )
}

export async function updateTicket(id: number, patch: { status?: Status; priority?: Priority }): Promise<Ticket> {
  if (currentUser().role !== 'admin') throw new ApiError(403, 'Доступно только администратору')
  const { ticket } = await getTicket(id) // заодно проверка, что заявка есть
  await delay()
  const o: Partial<Override> = { ...db.overrides[id], updatedAt: now() }
  if (patch.priority) o.priority = patch.priority
  if (patch.status) {
    o.status = patch.status
    o.closedAt = patch.status === 'closed' ? (ticket.closedAt ?? now()) : null
  }
  db.overrides[id] = o
  save()
  return { ...ticket, ...o }
}

export interface CommentView extends Comment {
  author: { id: number; fullName: string; role: Role }
}

export async function listComments(ticketId: number): Promise<CommentView[]> {
  await getTicket(ticketId) // доступ проверяет сервер: чужая заявка — 404
  return db.comments
    .filter((c) => c.ticketId === ticketId)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .map((c) => {
      const a = userById(c.authorId)
      return { ...c, author: { id: a.id, fullName: a.fullName, role: a.role } }
    })
}

export async function addComment(ticketId: number, body: string): Promise<void> {
  const u = currentUser()
  const { ticket } = await getTicket(ticketId)
  await delay()
  if (ticket.status === 'closed') throw new ApiError(409, 'Заявка закрыта, комментарии недоступны')
  const text = body.trim()
  if (!text) throw new ApiError(422, 'Введите текст сообщения', { body: 'Введите текст сообщения' })
  db.comments.push({ id: nextId(db.comments), ticketId, authorId: u.id, body: text, createdAt: now() })
  save()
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

// Статистика пока считается здесь по списку всех заявок с сервера (сервер её посчитает в инкременте 6).
export async function getStats(): Promise<Stats> {
  if (currentUser().role !== 'admin') throw new ApiError(403, 'Доступно только администратору')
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

// Сброс тестовой переписки и изменённых статусов (кнопка на странице входа — удобно для демонстрации).
// Аккаунты и заявки хранятся в БД и не сбрасываются.
export function resetMockData() {
  try {
    localStorage.removeItem(DB_KEY)
  } catch {
    // ничего страшного
  }
  location.reload()
}
