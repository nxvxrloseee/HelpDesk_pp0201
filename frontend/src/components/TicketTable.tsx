import { useNavigate } from 'react-router-dom'
import { formatDate, ticketNo } from '../format'
import type { TicketRow } from '../api'
import type { Category } from '../types'
import { Empty, PriorityBadge, StatusBadge } from './ui'

interface Props {
  tickets: TicketRow[]
  categories: Category[]
  basePath: string // '/tickets' или '/admin/tickets'
  showAuthor?: boolean // только в панели администратора
  emptyText?: string
}

export function TicketTable({ tickets, categories, basePath, showAuthor, emptyText = 'Заявок не найдено' }: Props) {
  const navigate = useNavigate()
  const catName = (id: number) => categories.find((c) => c.id === id)?.name ?? '—'

  if (tickets.length === 0) return <Empty>{emptyText}</Empty>

  return (
    <div className="table-wrap">
      <table className="table">
        <thead>
          <tr>
            <th>№</th>
            <th>Название</th>
            {showAuthor && <th>Автор</th>}
            <th>Категория</th>
            <th>Приоритет</th>
            <th>Статус</th>
            <th>Создана</th>
          </tr>
        </thead>
        <tbody>
          {tickets.map((t) => (
            <tr key={t.id} className="row-link" onClick={() => navigate(`${basePath}/${t.id}`)}>
              <td className="muted mono">{ticketNo(t.id)}</td>
              <td className="cell-title">{t.title}</td>
              {showAuthor && <td className="nowrap">{t.authorName}</td>}
              <td className="nowrap">{catName(t.categoryId)}</td>
              <td>
                <PriorityBadge priority={t.priority} />
              </td>
              <td>
                <StatusBadge status={t.status} />
              </td>
              <td className="muted nowrap">{formatDate(t.createdAt)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
