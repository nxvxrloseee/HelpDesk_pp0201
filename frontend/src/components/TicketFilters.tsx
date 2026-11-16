import { EMPTY_FILTER, type TicketFilter } from '../api'
import { PRIORITIES, PRIORITY_LABELS, STATUSES, STATUS_LABELS, type Category, type Priority, type Status } from '../types'

interface Props {
  value: TicketFilter
  categories: Category[]
  onChange: (f: TicketFilter) => void
}

export function TicketFilters({ value, categories, onChange }: Props) {
  const set = (patch: Partial<TicketFilter>) => onChange({ ...value, ...patch })
  const dirty =
    value.q || value.status || value.categoryId || value.priority || value.sort !== EMPTY_FILTER.sort

  return (
    <div className="filters">
      <input
        className="input filters-search"
        type="search"
        aria-label="Поиск по названию или номеру заявки"
        maxLength={200}
        placeholder="Поиск по названию или номеру (#12)"
        value={value.q}
        onChange={(e) => set({ q: e.target.value })}
      />
      <select className="input" value={value.status} onChange={(e) => set({ status: e.target.value as Status | '' })}>
        <option value="">Все статусы</option>
        {STATUSES.map((s) => (
          <option key={s} value={s}>
            {STATUS_LABELS[s]}
          </option>
        ))}
      </select>
      <select
        className="input"
        value={value.categoryId}
        onChange={(e) => set({ categoryId: e.target.value ? Number(e.target.value) : '' })}
      >
        <option value="">Все категории</option>
        {categories.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </select>
      <select
        className="input"
        value={value.priority}
        onChange={(e) => set({ priority: e.target.value as Priority | '' })}
      >
        <option value="">Все приоритеты</option>
        {PRIORITIES.map((p) => (
          <option key={p} value={p}>
            {PRIORITY_LABELS[p]}
          </option>
        ))}
      </select>
      <select
        className="input"
        value={value.sort}
        onChange={(e) => set({ sort: e.target.value as TicketFilter['sort'] })}
      >
        <option value="created_desc">Сначала новые</option>
        <option value="created_asc">Сначала старые</option>
      </select>
      {dirty && (
        <button className="btn btn-ghost" onClick={() => onChange(EMPTY_FILTER)}>
          Сбросить
        </button>
      )}
    </div>
  )
}
