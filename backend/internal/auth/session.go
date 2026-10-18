package auth

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"errors"
	"net/http"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

const (
	CookieName = "helpdesk_session"
	SessionTTL = 7 * 24 * time.Hour
)

var ErrNoSession = errors.New("сессия не найдена или истекла")

// В cookie лежит случайный токен, а в БД — только его SHA-256:
// украденная копия таблицы sessions не позволит войти от чужого имени.
func hashToken(token string) []byte {
	sum := sha256.Sum256([]byte(token))
	return sum[:]
}

// CreateSession создаёт сессию и возвращает токен для cookie.
func CreateSession(ctx context.Context, db *pgxpool.Pool, userID int64) (string, error) {
	buf := make([]byte, 32) // 256 бит случайности
	if _, err := rand.Read(buf); err != nil {
		return "", err
	}
	token := base64.RawURLEncoding.EncodeToString(buf)

	// Заодно убираем истёкшие сессии — отдельная фоновая задача для учебного проекта не нужна.
	if _, err := db.Exec(ctx, `DELETE FROM sessions WHERE expires_at < now()`); err != nil {
		return "", err
	}
	_, err := db.Exec(ctx,
		`INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, $3)`,
		hashToken(token), userID, time.Now().Add(SessionTTL))
	if err != nil {
		return "", err
	}
	return token, nil
}

// UserIDBySession возвращает владельца действующей сессии.
func UserIDBySession(ctx context.Context, db *pgxpool.Pool, token string) (int64, error) {
	var id int64
	err := db.QueryRow(ctx,
		`SELECT user_id FROM sessions WHERE token_hash = $1 AND expires_at > now()`,
		hashToken(token)).Scan(&id)
	if errors.Is(err, pgx.ErrNoRows) {
		return 0, ErrNoSession
	}
	return id, err
}

func DeleteSession(ctx context.Context, db *pgxpool.Pool, token string) error {
	_, err := db.Exec(ctx, `DELETE FROM sessions WHERE token_hash = $1`, hashToken(token))
	return err
}

// DeleteOtherSessions завершает все входы пользователя, кроме текущего (после смены пароля).
func DeleteOtherSessions(ctx context.Context, db *pgxpool.Pool, userID int64, keepToken string) error {
	_, err := db.Exec(ctx,
		`DELETE FROM sessions WHERE user_id = $1 AND token_hash <> $2`, userID, hashToken(keepToken))
	return err
}

// SetCookie: HttpOnly — недоступна JavaScript, SameSite=Lax — не отправляется с запросами
// с чужих сайтов (защита от CSRF вместе с проверкой Content-Type в API).
func SetCookie(w http.ResponseWriter, token string, secure bool) {
	http.SetCookie(w, &http.Cookie{
		Name:     CookieName,
		Value:    token,
		Path:     "/",
		MaxAge:   int(SessionTTL.Seconds()),
		HttpOnly: true,
		Secure:   secure,
		SameSite: http.SameSiteLaxMode,
	})
}

func ClearCookie(w http.ResponseWriter, secure bool) {
	http.SetCookie(w, &http.Cookie{
		Name:     CookieName,
		Value:    "",
		Path:     "/",
		MaxAge:   -1,
		HttpOnly: true,
		Secure:   secure,
		SameSite: http.SameSiteLaxMode,
	})
}
