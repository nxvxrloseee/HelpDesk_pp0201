package httpapi_test

import (
	"context"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/jackc/pgx/v5/pgxpool"

	"helpdesk/internal/auth"
	"helpdesk/internal/tickets"
	"helpdesk/internal/users"
)

func newTicket(title string) map[string]any {
	return map[string]any{
		"title":       title,
		"description": "Принтер принимает задание, но ничего не печатает.",
		"categoryId":  1,
		"priority":    "high",
	}
}

func createTicket(t *testing.T, c *client, title string) response {
	t.Helper()
	r := c.do("POST", "/api/tickets", newTicket(title))
	expect(t, r, http.StatusCreated)
	return r
}

// loginAdmin создаёт администратора (как при первом запуске сервера) и входит под ним.
func loginAdmin(t *testing.T, srv *httptest.Server, pool *pgxpool.Pool) *client {
	t.Helper()
	if _, err := users.EnsureAdmin(context.Background(), pool, auth.HashPassword, "admin@mail.ru", pwd, "Админ"); err != nil {
		t.Fatal(err)
	}
	c := newClient(t, srv)
	expect(t, c.do("POST", "/api/auth/login", map[string]string{"email": "admin@mail.ru", "password": pwd}), http.StatusOK)
	return c
}

func TestCreateTicket(t *testing.T) {
	srv, _ := setup(t)
	c := newClient(t, srv)
	me := register(t, c, "anna@mail.ru")

	r := createTicket(t, c, "  Не печатает принтер  ")
	b := r.Body
	if b["title"] != "Не печатает принтер" || b["status"] != "new" || b["priority"] != "high" ||
		b["categoryId"] != float64(1) || b["userId"] != me.Body["id"] || b["closedAt"] != nil {
		t.Fatalf("создана заявка %v", b)
	}
	if b["createdAt"] == nil || b["id"] == nil {
		t.Fatalf("база не проставила номер и дату: %v", b)
	}

	list := c.do("GET", "/api/tickets", nil)
	expect(t, list, http.StatusOK)
	if len(list.List) != 1 {
		t.Fatalf("в списке %d заявок, ожидалась 1", len(list.List))
	}
	if row := list.List[0].(map[string]any); row["authorName"] != "Анна Петрова" || row["id"] != b["id"] {
		t.Errorf("строка списка = %v", row)
	}

	one := c.do("GET", fmt.Sprintf("/api/tickets/%v", b["id"]), nil)
	expect(t, one, http.StatusOK)
	ticket, _ := one.Body["ticket"].(map[string]any)
	author, _ := one.Body["author"].(map[string]any)
	if ticket["title"] != "Не печатает принтер" || author["email"] != "anna@mail.ru" {
		t.Errorf("заявка = %v", one.Body)
	}
}

func TestCreateTicketValidation(t *testing.T) {
	srv, _ := setup(t)
	c := newClient(t, srv)
	register(t, c, "anna@mail.ru")

	r := c.do("POST", "/api/tickets", map[string]any{"title": " ab ", "description": "сломалось", "categoryId": 99, "priority": "urgent"})
	expect(t, r, http.StatusUnprocessableEntity)
	for _, name := range []string{"title", "description", "categoryId", "priority"} {
		if field(r, name) == "" {
			t.Errorf("нет ошибки для поля %s: %v", name, r.Body)
		}
	}

	// Длина — в символах, а не в байтах: 3 русские буквы проходят, 201 — нет.
	expect(t, c.do("POST", "/api/tickets", newTicket("ПК!")), http.StatusCreated)
	r = c.do("POST", "/api/tickets", newTicket(strings.Repeat("я", 201)))
	expect(t, r, http.StatusUnprocessableEntity)
	if field(r, "title") == "" {
		t.Error("название из 201 символа принято")
	}

	// Статус выбирать нельзя: лишнее поле — ошибка, а не тихо проигнорированное значение.
	bad := newTicket("Не печатает принтер")
	bad["status"] = "done"
	expect(t, c.do("POST", "/api/tickets", bad), http.StatusBadRequest)

	if list := c.do("GET", "/api/tickets", nil); len(list.List) != 1 {
		t.Errorf("после ошибок в базе %d заявок, ожидалась 1", len(list.List))
	}
}

func TestTicketAccess(t *testing.T) {
	srv, pool := setup(t)
	expect(t, newClient(t, srv).do("GET", "/api/tickets", nil), http.StatusUnauthorized)
	expect(t, newClient(t, srv).do("POST", "/api/tickets", newTicket("Не печатает принтер")), http.StatusUnauthorized)

	anna := newClient(t, srv)
	register(t, anna, "anna@mail.ru")
	id := createTicket(t, anna, "Заявка Анны").Body["id"]

	ivan := newClient(t, srv)
	expect(t, ivan.do("POST", "/api/auth/register",
		map[string]string{"fullName": "Иван Сидоров", "email": "ivan@mail.ru", "password": pwd}), http.StatusCreated)
	createTicket(t, ivan, "Заявка Ивана")

	// Чужая заявка не видна ни в списке, ни по номеру.
	if list := ivan.do("GET", "/api/tickets", nil); len(list.List) != 1 || list.List[0].(map[string]any)["title"] != "Заявка Ивана" {
		t.Errorf("Иван видит %v", list.List)
	}
	expect(t, ivan.do("GET", fmt.Sprintf("/api/tickets/%v", id), nil), http.StatusNotFound)
	expect(t, ivan.do("GET", "/api/tickets/999", nil), http.StatusNotFound)
	expect(t, ivan.do("GET", "/api/tickets/abc", nil), http.StatusNotFound)

	// Администратор видит все заявки с авторами, открывает любую, но сам заявки не создаёт.
	admin := loginAdmin(t, srv, pool)
	list := admin.do("GET", "/api/tickets", nil)
	expect(t, list, http.StatusOK)
	if len(list.List) != 2 {
		t.Fatalf("администратор видит %d заявок, ожидалось 2", len(list.List))
	}
	first, second := list.List[0].(map[string]any), list.List[1].(map[string]any)
	if first["authorName"] != "Иван Сидоров" || second["authorName"] != "Анна Петрова" {
		t.Errorf("ожидались новые сверху и имена авторов: %v", list.List)
	}
	expect(t, admin.do("GET", fmt.Sprintf("/api/tickets/%v", id), nil), http.StatusOK)
	expect(t, admin.do("POST", "/api/tickets", newTicket("Заявка админа")), http.StatusForbidden)

	// Число заявок в карточке пользователя теперь считается по базе.
	if u := admin.do("GET", "/api/admin/users/1", nil); u.Body["ticketCount"] != float64(1) {
		t.Errorf("ticketCount = %v", u.Body["ticketCount"])
	}
}

func TestSeedDemoTickets(t *testing.T) {
	srv, pool := setup(t)
	ctx := context.Background()
	if _, err := users.EnsureAdmin(ctx, pool, auth.HashPassword, "admin@helpdesk.local", pwd, "Админ"); err != nil {
		t.Fatal(err)
	}
	if _, err := users.SeedDemo(ctx, pool, auth.HashPassword, pwd); err != nil {
		t.Fatal(err)
	}
	n, err := tickets.SeedDemo(ctx, pool)
	if err != nil || n != 18 {
		t.Fatalf("создано %d, ошибка %v", n, err)
	}
	if n, err := tickets.SeedDemo(ctx, pool); n != 0 || err != nil {
		t.Errorf("повторный запуск: создано %d, ошибка %v", n, err)
	}

	// Первая настоящая заявка продолжает нумерацию после демо-заявок.
	c := newClient(t, srv)
	expect(t, c.do("POST", "/api/auth/login", map[string]string{"email": "user@helpdesk.local", "password": pwd}), http.StatusOK)
	if id := createTicket(t, c, "Новая заявка").Body["id"]; id != float64(19) {
		t.Errorf("номер новой заявки = %v, ожидался 19", id)
	}
	// У Анны Петровой (user@) 7 демо-заявок + новая.
	if list := c.do("GET", "/api/tickets", nil); len(list.List) != 8 {
		t.Errorf("у user@ %d заявок, ожидалось 8", len(list.List))
	}
}

func TestUpdateTicket(t *testing.T) {
	srv, pool := setup(t)
	anna := newClient(t, srv)
	register(t, anna, "anna@mail.ru")
	created := createTicket(t, anna, "Не печатает принтер").Body
	path := fmt.Sprintf("/api/tickets/%v", created["id"])

	// Менять статус может только администратор.
	expect(t, newClient(t, srv).do("PATCH", path, map[string]string{"status": "done"}), http.StatusUnauthorized)
	expect(t, anna.do("PATCH", path, map[string]string{"status": "done"}), http.StatusForbidden)

	admin := loginAdmin(t, srv, pool)
	patch := func(body map[string]string) map[string]any {
		t.Helper()
		r := admin.do("PATCH", path, body)
		expect(t, r, http.StatusOK)
		return r.Body
	}

	b := patch(map[string]string{"status": "in_progress"})
	if b["status"] != "in_progress" || b["priority"] != "high" || b["closedAt"] != nil || b["updatedAt"] == created["updatedAt"] {
		t.Fatalf("после смены статуса: %v", b)
	}

	b = patch(map[string]string{"priority": "critical"})
	if b["status"] != "in_progress" || b["priority"] != "critical" {
		t.Fatalf("приоритет поменялся вместе со статусом: %v", b)
	}

	// То же значение — ничего не изменилось, дата обновления прежняя.
	if again := patch(map[string]string{"priority": "critical"}); again["updatedAt"] != b["updatedAt"] {
		t.Errorf("дата обновления сдвинулась без изменений: %v → %v", b["updatedAt"], again["updatedAt"])
	}

	// Закрытие ставит дату закрытия; повторное закрытие её не сдвигает; возврат в работу стирает.
	closed := patch(map[string]string{"status": "closed"})
	if closed["closedAt"] == nil {
		t.Fatalf("у закрытой заявки нет даты закрытия: %v", closed)
	}
	if again := patch(map[string]string{"status": "closed", "priority": "low"}); again["closedAt"] != closed["closedAt"] {
		t.Errorf("повторное закрытие сдвинуло дату: %v → %v", closed["closedAt"], again["closedAt"])
	}
	if reopened := patch(map[string]string{"status": "in_progress"}); reopened["closedAt"] != nil {
		t.Errorf("у открытой заново заявки осталась дата закрытия: %v", reopened)
	}

	// Автор видит изменения администратора.
	one := anna.do("GET", path, nil)
	if tk, _ := one.Body["ticket"].(map[string]any); tk["status"] != "in_progress" || tk["priority"] != "low" {
		t.Errorf("автор видит %v", one.Body["ticket"])
	}

	// Ошибки.
	r := admin.do("PATCH", path, map[string]string{"status": "lost", "priority": "urgent"})
	expect(t, r, http.StatusUnprocessableEntity)
	if field(r, "status") == "" || field(r, "priority") == "" {
		t.Errorf("нет ошибок полей: %v", r.Body)
	}
	expect(t, admin.do("PATCH", path, map[string]string{}), http.StatusUnprocessableEntity)
	expect(t, admin.do("PATCH", path, map[string]string{"title": "Другое название"}), http.StatusBadRequest)
	expect(t, admin.do("PATCH", "/api/tickets/999", map[string]string{"status": "done"}), http.StatusNotFound)
}
