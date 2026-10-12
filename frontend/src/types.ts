// Типы повторяют схему БД из docs/design.md (раздел 6) и ответы REST API (раздел 7).

export type Role = 'user' | 'admin'

export type Priority = 'low' | 'medium' | 'high' | 'critical'

export type Status = 'new' | 'accepted' | 'in_progress' | 'waiting' | 'done' | 'closed'

export interface User {
  id: number
  email: string
  fullName: string
  phone: string | null
  role: Role
  createdAt: string // ISO 8601
}

export interface Category {
  id: number
  name: string
}

export interface Ticket {
  id: number // номер заявки
  userId: number
  categoryId: number
  title: string
  description: string
  priority: Priority
  status: Status
  createdAt: string
  updatedAt: string
  closedAt: string | null
}

export interface Comment {
  id: number
  ticketId: number
  authorId: number
  body: string
  createdAt: string
}

export const PRIORITIES: Priority[] = ['low', 'medium', 'high', 'critical']

export const STATUSES: Status[] = ['new', 'accepted', 'in_progress', 'waiting', 'done', 'closed']

export const PRIORITY_LABELS: Record<Priority, string> = {
  low: 'Низкий',
  medium: 'Средний',
  high: 'Высокий',
  critical: 'Критический',
}

export const STATUS_LABELS: Record<Status, string> = {
  new: 'Новая',
  accepted: 'Принята',
  in_progress: 'В работе',
  waiting: 'Ожидает ответа',
  done: 'Выполнена',
  closed: 'Закрыта',
}
