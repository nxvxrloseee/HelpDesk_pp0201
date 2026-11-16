package httpapi_test

import (
	"fmt"
	"net/http"
	"strings"
	"testing"
)

func TestCommentConversation(t *testing.T) {
	srv, pool := setup(t)
	owner := newClient(t, srv)
	register(t, owner, "owner@mail.ru")
	ticket := createTicket(t, owner, "Проблема принтера")
	path := fmt.Sprintf("/api/tickets/%v/comments", ticket.Body["id"])
	expect(t, newClient(t, srv).do("GET", path, nil), 401)
	expect(t, newClient(t, srv).do("POST", path, map[string]string{"body": "Здравствуйте"}), 401)
	other := newClient(t, srv)
	register(t, other, "other@mail.ru")
	expect(t, other.do("GET", path, nil), 404)
	expect(t, other.do("POST", path, map[string]string{"body": "Чужое сообщение"}), 404)
	empty := owner.do("GET", path, nil)
	expect(t, empty, 200)
	if len(empty.List) != 0 {
		t.Fatal(empty)
	}
	for _, body := range []string{"   ", strings.Repeat("я", 5001)} {
		r := owner.do("POST", path, map[string]string{"body": body})
		expect(t, r, 422)
		if field(r, "body") == "" {
			t.Fatal(r)
		}
	}
	expect(t, owner.do("POST", path, map[string]any{"body": "Текст", "authorId": 999}), 400)
	first := owner.do("POST", path, map[string]string{"body": "  Принтер не работает  "})
	expect(t, first, 201)
	if first.Body["body"] != "Принтер не работает" {
		t.Fatal(first)
	}
	admin := loginAdmin(t, srv, pool)
	reply := admin.do("POST", path, map[string]string{"body": "Проверьте подключение"})
	expect(t, reply, 201)
	author := reply.Body["author"].(map[string]any)
	if author["role"] != "admin" {
		t.Fatal(author)
	}
	list := owner.do("GET", path, nil)
	expect(t, list, 200)
	if len(list.List) != 2 || list.List[0].(map[string]any)["id"] != first.Body["id"] {
		t.Fatal(list)
	}
	expect(t, admin.do("PATCH", fmt.Sprintf("/api/tickets/%v", ticket.Body["id"]), map[string]string{"status": "closed"}), http.StatusOK)
	expect(t, owner.do("POST", path, map[string]string{"body": "Поздний ответ"}), 409)
	expect(t, admin.do("POST", path, map[string]string{"body": "Поздний ответ"}), 409)
	history := owner.do("GET", path, nil)
	expect(t, history, 200)
	if len(history.List) != 2 {
		t.Fatal(history)
	}
	// Повторный вход подтверждает, что история общая и хранится на сервере.
	again := newClient(t, srv)
	expect(t, again.do("POST", "/api/auth/login", map[string]string{"email": "owner@mail.ru", "password": pwd}), 200)
	if r := again.do("GET", path, nil); len(r.List) != 2 {
		t.Fatal(r)
	}
}
