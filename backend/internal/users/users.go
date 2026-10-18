// Package users — пользователи: хранение, профиль, проверка данных.
package users

import (
	"context"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
)

type Role string

const (
	RoleUser  Role = "user"
	RoleAdmin Role = "admin"
)

// User — то, что видит клиент. Хеш пароля сюда не входит и в JSON не попадает никогда.
type User struct {
	ID        int64     `json:"id"`
	Email     string    `json:"email"`
	FullName  string    `json:"fullName"`
	Phone     *string   `json:"phone"`
	Role      Role      `json:"role"`
	CreatedAt time.Time `json:"createdAt"`
}

var (
	ErrNotFound   = errors.New("пользователь не найден")
	ErrEmailTaken = errors.New("email уже зарегистрирован")
)

const userColumns = `id, email, full_name, phone, role, created_at`

func scanUser(row pgx.Row) (User, error) {
	var u User
	err := row.Scan(&u.ID, &u.Email, &u.FullName, &u.Phone, &u.Role, &u.CreatedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return User{}, ErrNotFound
	}
	return u, err
}

// isUniqueViolation — нарушение уникального индекса (у нас это только email).
func isUniqueViolation(err error) bool {
	var pgErr *pgconn.PgError
	return errors.As(err, &pgErr) && pgErr.Code == "23505"
}

func Create(ctx context.Context, db *pgxpool.Pool, email, fullName, passwordHash string, role Role) (User, error) {
	u, err := scanUser(db.QueryRow(ctx,
		`INSERT INTO users (email, full_name, password_hash, role) VALUES ($1, $2, $3, $4)
		 RETURNING `+userColumns,
		email, fullName, passwordHash, role))
	if isUniqueViolation(err) {
		return User{}, ErrEmailTaken
	}
	return u, err
}

func ByID(ctx context.Context, db *pgxpool.Pool, id int64) (User, error) {
	return scanUser(db.QueryRow(ctx, `SELECT `+userColumns+` FROM users WHERE id = $1`, id))
}

// ByEmailWithHash нужен только для входа: возвращает пользователя вместе с хешем пароля.
func ByEmailWithHash(ctx context.Context, db *pgxpool.Pool, email string) (User, string, error) {
	var u User
	var hash string
	err := db.QueryRow(ctx,
		`SELECT `+userColumns+`, password_hash FROM users WHERE lower(email) = lower($1)`, email).
		Scan(&u.ID, &u.Email, &u.FullName, &u.Phone, &u.Role, &u.CreatedAt, &hash)
	if errors.Is(err, pgx.ErrNoRows) {
		return User{}, "", ErrNotFound
	}
	return u, hash, err
}

// EmailTaken проверяет, занят ли email другим пользователем (exceptID — сам пользователь при смене профиля).
// Нужен, чтобы показать эту ошибку вместе с остальными; от гонок всё равно защищает уникальный индекс.
func EmailTaken(ctx context.Context, db *pgxpool.Pool, email string, exceptID int64) (bool, error) {
	var taken bool
	err := db.QueryRow(ctx,
		`SELECT EXISTS (SELECT 1 FROM users WHERE lower(email) = lower($1) AND id <> $2)`, email, exceptID).Scan(&taken)
	return taken, err
}

func PasswordHash(ctx context.Context, db *pgxpool.Pool, id int64) (string, error) {
	var hash string
	err := db.QueryRow(ctx, `SELECT password_hash FROM users WHERE id = $1`, id).Scan(&hash)
	if errors.Is(err, pgx.ErrNoRows) {
		return "", ErrNotFound
	}
	return hash, err
}

func UpdateProfile(ctx context.Context, db *pgxpool.Pool, id int64, email, fullName string, phone *string) (User, error) {
	u, err := scanUser(db.QueryRow(ctx,
		`UPDATE users SET email = $2, full_name = $3, phone = $4, updated_at = now()
		 WHERE id = $1 RETURNING `+userColumns,
		id, email, fullName, phone))
	if isUniqueViolation(err) {
		return User{}, ErrEmailTaken
	}
	return u, err
}

func UpdatePassword(ctx context.Context, db *pgxpool.Pool, id int64, passwordHash string) error {
	_, err := db.Exec(ctx, `UPDATE users SET password_hash = $2, updated_at = now() WHERE id = $1`, id, passwordHash)
	return err
}

// TicketCount — сколько заявок создал пользователь (для карточки в панели администратора).
func TicketCount(ctx context.Context, db *pgxpool.Pool, id int64) (int, error) {
	var n int
	err := db.QueryRow(ctx, `SELECT count(*) FROM tickets WHERE user_id = $1`, id).Scan(&n)
	return n, err
}
