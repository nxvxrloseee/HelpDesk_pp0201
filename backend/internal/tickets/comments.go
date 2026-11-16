package tickets

import (
	"context"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

var ErrClosed = errors.New("заявка закрыта")

type CommentAuthor struct {
	ID       int64  `json:"id"`
	FullName string `json:"fullName"`
	Role     string `json:"role"`
}
type Comment struct {
	ID        int64         `json:"id"`
	TicketID  int64         `json:"ticketId"`
	AuthorID  int64         `json:"authorId"`
	Body      string        `json:"body"`
	CreatedAt time.Time     `json:"createdAt"`
	Author    CommentAuthor `json:"author"`
}

func ListComments(ctx context.Context, db *pgxpool.Pool, ticketID int64) ([]Comment, error) {
	rows, err := db.Query(ctx, `SELECT c.id,c.ticket_id,c.author_id,c.body,c.created_at,u.full_name,u.role
 FROM comments c JOIN users u ON u.id=c.author_id WHERE c.ticket_id=$1 ORDER BY c.created_at,c.id`, ticketID)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(row pgx.CollectableRow) (Comment, error) {
		var c Comment
		err := row.Scan(&c.ID, &c.TicketID, &c.AuthorID, &c.Body, &c.CreatedAt, &c.Author.FullName, &c.Author.Role)
		c.Author.ID = c.AuthorID
		return c, err
	})
}

// Блокировка заявки сериализует отправку сообщения и закрытие заявки.
// Проверка прав выполняется внутри той же транзакции.
func AddComment(ctx context.Context, db *pgxpool.Pool, ticketID, authorID int64, admin bool, body string) (Comment, error) {
	tx, err := db.Begin(ctx)
	if err != nil {
		return Comment{}, err
	}
	defer tx.Rollback(ctx)
	var owner int64
	var status Status
	err = tx.QueryRow(ctx, `SELECT user_id,status FROM tickets WHERE id=$1 FOR UPDATE`, ticketID).Scan(&owner, &status)
	if errors.Is(err, pgx.ErrNoRows) || (err == nil && !admin && owner != authorID) {
		return Comment{}, ErrNotFound
	}
	if err != nil {
		return Comment{}, err
	}
	if status == StatusClosed {
		return Comment{}, ErrClosed
	}
	var c Comment
	err = tx.QueryRow(ctx, `INSERT INTO comments(ticket_id,author_id,body) VALUES($1,$2,$3) RETURNING id,ticket_id,author_id,body,created_at`, ticketID, authorID, body).Scan(&c.ID, &c.TicketID, &c.AuthorID, &c.Body, &c.CreatedAt)
	if err != nil {
		return Comment{}, err
	}
	_, err = tx.Exec(ctx, `UPDATE tickets SET updated_at=clock_timestamp() WHERE id=$1`, ticketID)
	if err != nil {
		return Comment{}, err
	}
	c.Author.ID = authorID
	err = tx.QueryRow(ctx, `SELECT full_name,role FROM users WHERE id=$1`, authorID).Scan(&c.Author.FullName, &c.Author.Role)
	if err != nil {
		return Comment{}, err
	}
	return c, tx.Commit(ctx)
}
