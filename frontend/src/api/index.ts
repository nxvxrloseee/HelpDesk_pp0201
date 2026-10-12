// Слой доступа к данным. Сигнатуры повторяют REST API из docs/design.md (раздел 7).
// Пока (неделя 2) данные берутся из mockData и хранятся в localStorage браузера;
// когда появится Go-сервер, тела функций заменятся на fetch('/api/...'), а страницы не изменятся.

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

type StoredUser = User & { password: string }

interface DB {
  users: StoredUser[]
  categories: Category[]
  tickets: Ticket[]
  comments: Comment[]
}

const DB_KEY = 'helpdesk-mock-db-v1'
const SESSION_KEY = 'helpdesk-session'

function load(): DB {
  try {
    const raw = localStorage.getItem(DB_KEY)
    if (raw) return JSON.parse(raw) as DB
  } catch {
    // нет доступа к localStorage или испорченные данные — начинаем с тестовых
  }
  return structuredClone({
    users: mockUsers,
    categories: mockCategories,
    tickets: mockTickets,
    comments: mockComments,
  })
}

const db = load()

function save() {
  try {
    localStorage.setItem(DB_KEY, JSON.stringify(db))
  } catch {
    // данные останутся только до перезагрузки страницы
  }
}

function sessionUserId(): number | null {
  try {
    const v = localStorage.getItem(SESSION_KEY)
    return v ? Number(v) : null
  } catch {
    return null
  }
}

function setSession(userId: number | null) {
  try {
    if (userId === null) localStorage.removeItem(SESSION_KEY)
    else localStorage.setItem(SESSION_KEY, String(userId))
  } catch {
    // без localStorage вход не переживёт перезагрузку
  }
}

// Имитация сетевой задержки, чтобы были видны состояния загрузки.
const delay = (ms = 150) => new Promise((r) => setTimeout(r, ms))

const nextId = (items: { id: number }[]) => items.reduce((m, x) => Math.max(m, x.id), 0) + 1

const now = () => new Date().toISOString()

// Настоящий сервер всегда присылает новый JSON; отдаём копии, чтобы страницы не держали ссылки на «базу».
const copy = <T>(x: T): T => structuredClone(x)

function publicUser(u: StoredUser): User {
  const { password: _password, ...rest } = u
  return rest
}

function currentUser(): StoredUser {
  const id = sessionUserId()
  const u = db.users.find((x) => x.id === id)
  if (!u) throw new ApiError(401, 'Требуется вход в систему')
  return u
}

function requireAdmin(): StoredUser {
  const u = currentUser()
  if (u.role !== 'admin') throw new ApiError(403, 'Доступно только администратору')
  return u
}

function findTicketFor(user: StoredUser, id: number): Ticket {
  const t = db.tickets.find((x) => x.id === id)
  if (!t || (user.role !== 'admin' && t.userId !== user.id)) {
    throw new ApiError(404, 'Заявка не найдена')
  }
  return t
}

// ───── Запросы к Go-серверу ─────

// request отправляет запрос в /api (Vite проксирует его на Go-сервер) и превращает
// JSON-ошибку сервера {"error", "fields"} в ApiError — так же, как это делают функции на тестовых данных.
async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response
  try {
    res = await fetch(path, { ...init, headers: { 'Content-Type': 'application/json', ...init?.headers } })
  } catch {
    throw new ApiError(0, 'Сервер недоступен. Проверьте, что backend запущен.')
  }
  const body = res.headers.get('Content-Type')?.includes('application/json') ? await res.json() : null
  if (!res.ok) {
    if (res.status >= 500 && !body) throw new ApiError(res.status, 'Сервер недоступен. Проверьте, что backend запущен.')
    throw new ApiError(res.status, body?.error ?? `Ошибка ${res.status}`, body?.fields ?? {})
  }
  return body as T
}

// ───── Проверка введённых данных ─────

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function validateProfile(fullName: string, email: string, selfId?: number) {
  const fields: Record<string, string> = {}
  if (fullName.trim().length < 2) fields.fullName = 'Введите имя (минимум 2 символа)'
  if (!EMAIL_RE.test(email.trim())) fields.email = 'Некорректный email'
  else if (db.users.some((u) => u.id !== selfId && u.email.toLowerCase() === email.trim().toLowerCase())) {
    fields.email = 'Этот email уже зарегистрирован'
  }
  return fields
}

function validatePassword(password: string) {
  if (password.length < 8) return 'Пароль должен быть не короче 8 символов'
  if (!/[a-zA-Zа-яА-Я]/.test(password) || !/\d/.test(password)) return 'Пароль должен содержать буквы и цифры'
  return null
}

function fail(fields: Record<string, string>) {
  if (Object.keys(fields).length > 0) throw new ApiError(422, 'Проверьте введённые данные', fields)
}

// ───── Авторизация и профиль ─────

export async function login(email: string, password: string): Promise<User> {
  await delay()
  const u = db.users.find((x) => x.email.toLowerCase() === email.trim().toLowerCase())
  if (!u || u.password !== password) throw new ApiError(401, 'Неверный email или пароль')
  setSession(u.id)
  return publicUser(u)
}

export async function register(input: { fullName: string; email: string; password: string }): Promise<User> {
  await delay()
  const fields = validateProfile(input.fullName, input.email)
  const pwErr = validatePassword(input.password)
  if (pwErr) fields.password = pwErr
  fail(fields)
  const u: StoredUser = {
    id: nextId(db.users),
    email: input.email.trim(),
    fullName: input.fullName.trim(),
    phone: null,
    role: 'user', // через регистрацию администратором стать нельзя
    createdAt: now(),
    password: input.password,
  }
  db.users.push(u)
  save()
  setSession(u.id)
  return publicUser(u)
}

export async function logout(): Promise<void> {
  await delay(50)
  setSession(null)
}

export async function me(): Promise<User | null> {
  await delay(50)
  const id = sessionUserId()
  const u = db.users.find((x) => x.id === id)
  return u ? publicUser(u) : null
}

export async function updateProfile(input: { fullName: string; email: string; phone: string }): Promise<User> {
  await delay()
  const u = currentUser()
  fail(validateProfile(input.fullName, input.email, u.id))
  u.fullName = input.fullName.trim()
  u.email = input.email.trim()
  u.phone = input.phone.trim() || null
  save()
  return publicUser(u)
}

export async function changePassword(oldPassword: string, newPassword: string): Promise<void> {
  await delay()
  const u = currentUser()
  const fields: Record<string, string> = {}
  if (u.password !== oldPassword) fields.oldPassword = 'Неверный текущий пароль'
  const pwErr = validatePassword(newPassword)
  if (pwErr) fields.newPassword = pwErr
  fail(fields)
  u.password = newPassword
  save()
}

// ───── Заявки ─────

// Неделя 3: категории уже приходят из PostgreSQL через Go-сервер.
export function listCategories(): Promise<Category[]> {
  return request<Category[]>('/api/categories')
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
    .map((t) => ({ ...t, authorName: db.users.find((x) => x.id === t.userId)?.fullName ?? '—' }))
}

export async function getTicket(id: number): Promise<{ ticket: Ticket; author: User }> {
  await delay()
  const u = currentUser()
  const ticket = findTicketFor(u, id)
  const author = db.users.find((x) => x.id === ticket.userId)!
  return { ticket: copy(ticket), author: publicUser(author) }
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
  if (!db.categories.some((c) => c.id === input.categoryId)) fields.categoryId = 'Выберите категорию'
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

// ───── Комментарии ─────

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
      const a = db.users.find((u) => u.id === c.authorId)!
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

// ───── Администратор ─────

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

export async function getUser(id: number): Promise<User & { ticketCount: number }> {
  await delay()
  requireAdmin()
  const u = db.users.find((x) => x.id === id)
  if (!u) throw new ApiError(404, 'Пользователь не найден')
  return { ...publicUser(u), ticketCount: db.tickets.filter((t) => t.userId === id).length }
}

// Сброс тестовых данных (кнопка на странице входа — удобно для демонстрации).
export function resetMockData() {
  try {
    localStorage.removeItem(DB_KEY)
    localStorage.removeItem(SESSION_KEY)
  } catch {
    // ничего страшного
  }
  location.reload()
}
