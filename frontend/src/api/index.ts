// Слой доступа к данным. Сигнатуры повторяют REST API из docs/design.md (раздел 7).
//
// Разработка инкрементная (docs/design.md, раздел 9), поэтому сейчас здесь две части:
//   • через Go-сервер: аккаунты, профиль, категории, данные пользователя для админа (инкремент 1, неделя 4);
//   • на тестовых данных (mockData + localStorage): заявки, переписка, статистика — переедут
//     на сервер в инкрементах 2–6. Страницы при этом не меняются.

import type { Category, Comment, Priority, Role, Status, Ticket, User } from '../types'
import { mockCategories, mockComments, mockTickets, mockUsers } from './mockData'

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

// Текущий пользователь нужен функциям на тестовых данных (чьи заявки показывать, кто автор).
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

export async function getUser(id: number): Promise<User & { ticketCount: number }> {
  const u = await request<User & { ticketCount: number }>(`/api/admin/users/${id}`)
  // Заявки пока в тестовых данных — считаем по ним, чтобы число совпадало с таблицей (до недели 5).
  return { ...u, ticketCount: db.tickets.filter((t) => t.userId === id).length }
}

// ───── Тестовые данные (заявки, переписка, статистика) ─────

interface DB {
  users: User[] // справочник имён авторов; совпадает с демо-пользователями в БД (id 1–5)
  tickets: Ticket[]
  comments: Comment[]
}

const DB_KEY = 'helpdesk-mock-db-v2'

function load(): DB {
  try {
    // Данные недели 2 (с паролями и мнимой сессией) больше не нужны.
    localStorage.removeItem('helpdesk-mock-db-v1')
    localStorage.removeItem('helpdesk-session')
    const raw = localStorage.getItem(DB_KEY)
    if (raw) return JSON.parse(raw) as DB
  } catch {
    // нет доступа к localStorage или испорченные данные — начинаем с тестовых
  }
  return structuredClone({ users: mockUsers, tickets: mockTickets, comments: mockComments })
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

// Настоящий сервер всегда присылает новый JSON; отдаём копии, чтобы страницы не держали ссылки на «базу».
const copy = <T>(x: T): T => structuredClone(x)

function currentUser(): User {
  if (!sessionUser) throw new ApiError(401, 'Требуется вход в систему')
  return sessionUser
}

function requireAdmin(): User {
  const u = currentUser()
  if (u.role !== 'admin') throw new ApiError(403, 'Доступно только администратору')
  return u
}

// Автор по id: из справочника демо-пользователей, сам вошедший пользователь или заглушка
// (пользователи, зарегистрированные на неделе 4, есть только в БД).
function userById(id: number): User {
  return (
    db.users.find((u) => u.id === id) ??
    (sessionUser?.id === id
      ? sessionUser
      : { id, email: '—', fullName: `Пользователь #${id}`, phone: null, role: 'user', createdAt: now() })
  )
}

function findTicketFor(user: User, id: number): Ticket {
  const t = db.tickets.find((x) => x.id === id)
  if (!t || (user.role !== 'admin' && t.userId !== user.id)) {
    throw new ApiError(404, 'Заявка не найдена')
  }
  return t
}

function fail(fields: Record<string, string>) {
  if (Object.keys(fields).length > 0) throw new ApiError(422, 'Проверьте введённые данные', fields)
}

export interface TicketFilter {
  q?: string // название или номер (#12 / 12)
  status?: Status | ''
  categoryId?: number | ''
  priority?: Priority | ''
  sort?: 'created_desc' | 'created_asc'
}

export const EMPTY_FILTER: TicketFilter = { q: '', status: '', categoryId: '', priority: '', sort: 'created_desc' }

export type TicketRow = Ticket & { authorName: string }

export async function listTickets(f: TicketFilter = {}): Promise<TicketRow[]> {
  await delay()
  const u = currentUser()
  let list = u.role === 'admin' ? db.tickets : db.tickets.filter((t) => t.userId === u.id)

  const q = f.q?.trim().toLowerCase()
  if (q) {
    const num = /^#?\d+$/.test(q) ? Number(q.replace('#', '')) : null
    list = list.filter((t) => t.id === num || t.title.toLowerCase().includes(q))
  }
  if (f.status) list = list.filter((t) => t.status === f.status)
  if (f.categoryId) list = list.filter((t) => t.categoryId === f.categoryId)
  if (f.priority) list = list.filter((t) => t.priority === f.priority)

  const dir = f.sort === 'created_asc' ? 1 : -1
  return [...list]
    .sort((a, b) => dir * a.createdAt.localeCompare(b.createdAt))
    .map((t) => ({ ...t, authorName: userById(t.userId).fullName }))
}

export async function getTicket(id: number): Promise<{ ticket: Ticket; author: User }> {
  await delay()
  const ticket = findTicketFor(currentUser(), id)
  return { ticket: copy(ticket), author: copy(userById(ticket.userId)) }
}

export async function createTicket(input: {
  title: string
  description: string
  categoryId: number
  priority: Priority
}): Promise<Ticket> {
  await delay()
  const u = currentUser()
  if (u.role !== 'user') throw new ApiError(403, 'Заявки создают пользователи')
  const fields: Record<string, string> = {}
  const title = input.title.trim()
  const description = input.description.trim()
  if (title.length < 3 || title.length > 200) fields.title = 'Название — от 3 до 200 символов'
  if (description.length < 10) fields.description = 'Опишите проблему подробнее (минимум 10 символов)'
  if (!mockCategories.some((c) => c.id === input.categoryId)) fields.categoryId = 'Выберите категорию'
  fail(fields)
  const t: Ticket = {
    id: nextId(db.tickets),
    userId: u.id,
    categoryId: input.categoryId,
    title,
    description,
    priority: input.priority,
    status: 'new',
    createdAt: now(),
    updatedAt: now(),
    closedAt: null,
  }
  db.tickets.push(t)
  save()
  return copy(t)
}

export async function updateTicket(id: number, patch: { status?: Status; priority?: Priority }): Promise<Ticket> {
  await delay()
  const admin = requireAdmin()
  const t = findTicketFor(admin, id)
  if (patch.priority) t.priority = patch.priority
  if (patch.status) {
    t.status = patch.status
    t.closedAt = patch.status === 'closed' ? now() : null
  }
  t.updatedAt = now()
  save()
  return copy(t)
}

export interface CommentView extends Comment {
  author: { id: number; fullName: string; role: Role }
}

export async function listComments(ticketId: number): Promise<CommentView[]> {
  await delay()
  findTicketFor(currentUser(), ticketId)
  return db.comments
    .filter((c) => c.ticketId === ticketId)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .map((c) => {
      const a = userById(c.authorId)
      return { ...c, author: { id: a.id, fullName: a.fullName, role: a.role } }
    })
}

export async function addComment(ticketId: number, body: string): Promise<void> {
  await delay()
  const u = currentUser()
  const t = findTicketFor(u, ticketId)
  if (t.status === 'closed') throw new ApiError(409, 'Заявка закрыта, комментарии недоступны')
  const text = body.trim()
  if (!text) throw new ApiError(422, 'Введите текст сообщения', { body: 'Введите текст сообщения' })
  db.comments.push({ id: nextId(db.comments), ticketId, authorId: u.id, body: text, createdAt: now() })
  t.updatedAt = now()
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

export async function getStats(): Promise<Stats> {
  await delay()
  requireAdmin()
  const t = db.tickets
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

// Сброс тестовых заявок и переписки (кнопка на странице входа — удобно для демонстрации).
// Аккаунты хранятся в БД и не сбрасываются.
export function resetMockData() {
  try {
    localStorage.removeItem(DB_KEY)
  } catch {
    // ничего страшного
  }
  location.reload()
}
