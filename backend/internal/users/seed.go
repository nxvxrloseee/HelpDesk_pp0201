package users

import (
	"context"
	"errors"

	"github.com/jackc/pgx/v5/pgxpool"
)

// HashFunc — функция хеширования пароля (auth.HashPassword); передаётся снаружи,
// чтобы пакет users не зависел от пакета auth.
type HashFunc func(string) (string, error)

// EnsureAdmin создаёт администратора при первом запуске. Через регистрацию стать админом нельзя —
// это единственный способ появиться пользователю с ролью admin.
func EnsureAdmin(ctx context.Context, db *pgxpool.Pool, hash HashFunc, email, password, fullName string) (created bool, err error) {
	if _, _, err := ByEmailWithHash(ctx, db, email); err == nil {
		return false, nil
	} else if !errors.Is(err, ErrNotFound) {
		return false, err
	}
	h, err := hash(password)
	if err != nil {
		return false, err
	}
	if _, err := Create(ctx, db, email, fullName, h, RoleAdmin); err != nil {
		return false, err
	}
	return true, nil
}

// Демонстрационные пользователи совпадают с тестовыми данными интерфейса (frontend/src/api/mockData.ts):
// на чистой базе после администратора они получают id 2–5, поэтому тестовые заявки остаются «своими»
// до недели 5, когда заявки тоже переедут в БД.
var demoUsers = []struct{ email, name, phone string }{
	{"user@helpdesk.local", "Анна Петрова", "+7 912 345-67-89"},
	{"ivanov@helpdesk.local", "Дмитрий Иванов", "+7 921 555-12-34"},
	{"smirnova@helpdesk.local", "Ольга Смирнова", ""},
	{"kozlov@helpdesk.local", "Павел Козлов", ""},
}

// SeedDemo создаёт демонстрационных пользователей, которых ещё нет. Пароль у всех одинаковый,
// но хеш считается для каждого отдельно: у bcrypt своя случайная соль на каждый хеш, и по таблице
// нельзя понять, что пароли совпадают. Существующих пользователей не трогаем и номера id не тратим.
func SeedDemo(ctx context.Context, db *pgxpool.Pool, hash HashFunc, password string) (int, error) {
	n := 0
	for _, d := range demoUsers {
		if _, _, err := ByEmailWithHash(ctx, db, d.email); err == nil {
			continue
		} else if !errors.Is(err, ErrNotFound) {
			return n, err
		}
		h, err := hash(password)
		if err != nil {
			return n, err
		}
		var phone *string
		if d.phone != "" {
			phone = &d.phone
		}
		if _, err := db.Exec(ctx,
			`INSERT INTO users (email, full_name, phone, password_hash) VALUES ($1, $2, $3, $4)`,
			d.email, d.name, phone, h); err != nil {
			return n, err
		}
		n++
	}
	return n, nil
}
