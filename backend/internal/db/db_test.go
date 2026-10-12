package db_test

import (
	"context"
	"errors"
	"os"
	"testing"

	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"

	"helpdesk/internal/db"
)

// Тесты работают с отдельной базой, потому что откатывают схему целиком.
// Запуск: TEST_DATABASE_URL=postgres://helpdesk:helpdesk@localhost:5433/helpdesk_test?sslmode=disable go test ./...
func testPool(t *testing.T) *pgxpool.Pool {
	t.Helper()
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("TEST_DATABASE_URL не задан — тесты с базой пропущены")
	}
	ctx := context.Background()
	pool, err := db.Connect(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	if err := db.Reset(ctx, pool); err != nil {
		t.Fatal("откат миграций:", err)
	}
	if _, err := db.Migrate(ctx, pool); err != nil {
		t.Fatal("миграции:", err)
	}
	return pool
}

// pgCode возвращает код ошибки PostgreSQL: 23505 — уникальность, 23503 — внешний ключ,
// 23001 — запрет удаления (ON DELETE RESTRICT), 23514 — CHECK, 22P02 — неверное значение ENUM.
func pgCode(err error) string {
	var pgErr *pgconn.PgError
	if errors.As(err, &pgErr) {
		return pgErr.Code
	}
	return ""
}

func mustExec(t *testing.T, pool *pgxpool.Pool, sql string, args ...any) {
	t.Helper()
	if _, err := pool.Exec(context.Background(), sql, args...); err != nil {
		t.Fatalf("%s: %v", sql, err)
	}
}

func TestMigrateUpDownUp(t *testing.T) {
	pool := testPool(t) // уже выполнил Reset + Migrate
	ctx := context.Background()

	if err := db.Reset(ctx, pool); err != nil {
		t.Fatal("повторный откат:", err)
	}
	version, err := db.Migrate(ctx, pool)
	if err != nil {
		t.Fatal("повторное применение:", err)
	}
	if version != 1 {
		t.Errorf("версия схемы = %d, ожидалась 1", version)
	}
	// Повторный Migrate ничего не делает и не падает.
	if _, err := db.Migrate(ctx, pool); err != nil {
		t.Fatal("идемпотентность:", err)
	}
}

func TestSeedCategories(t *testing.T) {
	pool := testPool(t)
	var n int
	if err := pool.QueryRow(context.Background(), `SELECT count(*) FROM categories`).Scan(&n); err != nil {
		t.Fatal(err)
	}
	if n != 5 {
		t.Errorf("категорий = %d, ожидалось 5", n)
	}
}

func TestConstraints(t *testing.T) {
	pool := testPool(t)
	ctx := context.Background()

	mustExec(t, pool, `INSERT INTO users (email, full_name, password_hash) VALUES ('Ivan@mail.ru', 'Иван', 'x')`)
	mustExec(t, pool, `INSERT INTO tickets (user_id, category_id, title, description) VALUES (1, 1, 'Не работает принтер', 'Описание')`)
	mustExec(t, pool, `INSERT INTO comments (ticket_id, author_id, body) VALUES (1, 1, 'Первое сообщение')`)

	cases := []struct {
		name string
		sql  string
		code string
	}{
		{"email уникален без учёта регистра", `INSERT INTO users (email, full_name, password_hash) VALUES ('ivan@MAIL.ru', 'Двойник', 'x')`, "23505"},
		{"заявка без существующего пользователя", `INSERT INTO tickets (user_id, category_id, title, description) VALUES (999, 1, 'Заявка', 'Описание')`, "23503"},
		{"несуществующая категория", `INSERT INTO tickets (user_id, category_id, title, description) VALUES (1, 99, 'Заявка', 'Описание')`, "23503"},
		{"слишком короткое название", `INSERT INTO tickets (user_id, category_id, title, description) VALUES (1, 1, 'ab', 'Описание')`, "23514"},
		{"неизвестный статус", `UPDATE tickets SET status = 'deleted' WHERE id = 1`, "22P02"},
		{"закрыта без даты закрытия", `UPDATE tickets SET status = 'closed' WHERE id = 1`, "23514"},
		{"нельзя удалить пользователя с заявками", `DELETE FROM users WHERE id = 1`, "23001"},
		{"нельзя удалить используемую категорию", `DELETE FROM categories WHERE id = 1`, "23001"},
		{"пустой комментарий", `INSERT INTO comments (ticket_id, author_id, body) VALUES (1, 1, '')`, "23514"},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			_, err := pool.Exec(ctx, c.sql)
			if got := pgCode(err); got != c.code {
				t.Errorf("код ошибки = %q (%v), ожидался %q", got, err, c.code)
			}
		})
	}

	t.Run("закрытие с датой проходит", func(t *testing.T) {
		mustExec(t, pool, `UPDATE tickets SET status = 'closed', closed_at = now() WHERE id = 1`)
	})

	t.Run("комментарии удаляются вместе с заявкой", func(t *testing.T) {
		mustExec(t, pool, `DELETE FROM tickets WHERE id = 1`)
		var n int
		if err := pool.QueryRow(ctx, `SELECT count(*) FROM comments`).Scan(&n); err != nil {
			t.Fatal(err)
		}
		if n != 0 {
			t.Errorf("осталось комментариев: %d", n)
		}
	})
}
