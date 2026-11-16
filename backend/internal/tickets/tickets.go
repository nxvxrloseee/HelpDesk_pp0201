package tickets

import (
	"context"
	"errors"
	"time"
	"unicode/utf8"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"helpdesk/internal/users"
)

type Priority string

const (
	PriorityLow      Priority = "low"
	PriorityMedium   Priority = "medium"
	PriorityHigh     Priority = "high"
	PriorityCritical Priority = "critical"
)

func (p Priority) Valid() bool {
	switch p {
	case PriorityLow, PriorityMedium, PriorityHigh, PriorityCritical:
		return true
	}
	return false
}

type Status string

const (
	StatusNew        Status = "new"
	StatusAccepted   Status = "accepted"
	StatusInProgress Status = "in_progress"
	StatusWaiting    Status = "waiting"
	StatusDone       Status = "done"
	StatusClosed     Status = "closed"
)

func (s Status) Valid() bool {
	switch s {
	case StatusNew, StatusAccepted, StatusInProgress, StatusWaiting, StatusDone, StatusClosed:
		return true
	}
	return false
}

// Ticket повторяет строку таблицы tickets (и тип Ticket в frontend/src/types.ts).
type Ticket struct {
	ID          int64      `json:"id"`
	UserID      int64      `json:"userId"`
	CategoryID  int16      `json:"categoryId"`
	Title       string     `json:"title"`
	Description string     `json:"description"`
	Priority    Priority   `json:"priority"`
	Status      Status     `json:"status"`
	CreatedAt   time.Time  `json:"createdAt"`
	UpdatedAt   time.Time  `json:"updatedAt"`
	ClosedAt    *time.Time `json:"closedAt"`
}

// Row — строка списка заявок: заявка и имя автора (столбец «Автор» в таблице администратора).
type Row struct {
	Ticket
	AuthorName string `json:"authorName"`
}

var ErrNotFound = errors.New("заявка не найдена")

const ticketColumns = `t.id, t.user_id, t.category_id, t.title, t.description, t.priority, t.status,
	t.created_at, t.updated_at, t.closed_at`

func scanTicket(row pgx.Row, extra ...any) (Ticket, error) {
	var t Ticket
	dest := append([]any{&t.ID, &t.UserID, &t.CategoryID, &t.Title, &t.Description, &t.Priority, &t.Status,
		&t.CreatedAt, &t.UpdatedAt, &t.ClosedAt}, extra...)
	err := row.Scan(dest...)
	if errors.Is(err, pgx.ErrNoRows) {
		return Ticket{}, ErrNotFound
	}
	return t, err
}

// NewTicket — то, что пользователь заполняет в форме «Новая заявка».
type NewTicket struct {
	Title       string   `json:"title"`
	Description string   `json:"description"`
	CategoryID  int16    `json:"categoryId"`
	Priority    Priority `json:"priority"`
}

// Validate проверяет поля формы (строки уже обрезаны от пробелов). Тексты ошибок совпадают с интерфейсом.
// Длины считаются в символах, а не байтах: «Принтер» — 7 символов, хотя в UTF-8 это 14 байт.
func (n NewTicket) Validate(ctx context.Context, db *pgxpool.Pool) (users.Fields, error) {
	f := users.Fields{}
	if l := utf8.RuneCountInString(n.Title); l < 3 || l > 200 {
		f["title"] = "Название — от 3 до 200 символов"
	}
	if l := utf8.RuneCountInString(n.Description); l < 10 {
		f["description"] = "Опишите проблему подробнее (минимум 10 символов)"
	} else if l > 10000 {
		f["description"] = "Описание — не длиннее 10 000 символов"
	}
	if !n.Priority.Valid() {
		f["priority"] = "Выберите приоритет"
	}
	var exists bool
	if err := db.QueryRow(ctx, `SELECT EXISTS (SELECT 1 FROM categories WHERE id = $1)`, n.CategoryID).Scan(&exists); err != nil {
		return nil, err
	}
	if !exists {
		f["categoryId"] = "Выберите категорию"
	}
	return f, nil
}

// Create сохраняет заявку. Номер, статус «Новая» и даты проставляет база.
func Create(ctx context.Context, db *pgxpool.Pool, userID int64, n NewTicket) (Ticket, error) {
	return scanTicket(db.QueryRow(ctx,
		`INSERT INTO tickets AS t (user_id, category_id, title, description, priority)
		 VALUES ($1, $2, $3, $4, $5) RETURNING `+ticketColumns,
		userID, n.CategoryID, n.Title, n.Description, n.Priority))
}

// Filter задаёт сочетание условий поиска. Все условия соединяются через AND.
type Filter struct {
	Query       string
	Number      int64
	Status      Status
	CategoryID  int16
	Priority    Priority
	OldestFirst bool
}

func List(ctx context.Context, db *pgxpool.Pool, userID int64, f Filter) ([]Row, error) {
	// Направление берётся из булевого флага, пользовательский текст в SQL не подставляется.
	order := "DESC"
	if f.OldestFirst {
		order = "ASC"
	}
	rows, err := db.Query(ctx,
		`SELECT `+ticketColumns+`, u.full_name
   FROM tickets t JOIN users u ON u.id=t.user_id
   WHERE ($1::bigint=0 OR t.user_id=$1)
     AND ($2::text='' OR strpos(lower(t.title),lower($2))>0 OR t.id=$3)
     AND ($4::text='' OR t.status::text=$4)
     AND ($5::smallint=0 OR t.category_id=$5)
     AND ($6::text='' OR t.priority::text=$6)
   ORDER BY t.created_at `+order+`, t.id `+order,
		userID, f.Query, f.Number, f.Status, f.CategoryID, f.Priority)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(row pgx.CollectableRow) (Row, error) {
		var r Row
		t, err := scanTicket(row, &r.AuthorName)
		r.Ticket = t
		return r, err
	})
}

func ByID(ctx context.Context, db *pgxpool.Pool, id int64) (Ticket, error) {
	return scanTicket(db.QueryRow(ctx, `SELECT `+ticketColumns+` FROM tickets t WHERE t.id = $1`, id))
}

// Patch — изменения, которые вносит администратор. nil — поле не меняется.
type Patch struct {
	Status   *Status   `json:"status"`
	Priority *Priority `json:"priority"`
}

func (p Patch) Validate() users.Fields {
	f := users.Fields{}
	if p.Status == nil && p.Priority == nil {
		f["status"] = "Укажите новый статус или приоритет"
	}
	if p.Status != nil && !p.Status.Valid() {
		f["status"] = "Неизвестный статус"
	}
	if p.Priority != nil && !p.Priority.Valid() {
		f["priority"] = "Выберите приоритет"
	}
	return f
}

// Update меняет статус и/или приоритет одним запросом, без чтения заявки заранее — так два администратора,
// меняющие одну заявку одновременно, не затрут изменения друг друга (один меняет статус, другой приоритет).
// Дата закрытия ставится при переходе в «Закрыта» (повторное закрытие её не сдвигает) и стирается при
// возврате в работу — этого требует ограничение CHECK в таблице. Дата обновления меняется, только если
// что-то действительно изменилось. В SET справа от «=» стоят старые значения столбцов.
func Update(ctx context.Context, db *pgxpool.Pool, id int64, p Patch) (Ticket, error) {
	return scanTicket(db.QueryRow(ctx,
		`UPDATE tickets AS t SET
		   status     = COALESCE($2, status),
		   priority   = COALESCE($3, priority),
		   closed_at  = CASE WHEN COALESCE($2, status) = 'closed' THEN COALESCE(closed_at, now()) END,
		   updated_at = CASE WHEN (COALESCE($2, status), COALESCE($3, priority)) IS DISTINCT FROM (status, priority)
		                     THEN now() ELSE updated_at END
		 WHERE id = $1
		 RETURNING `+ticketColumns,
		id, p.Status, p.Priority))
}
