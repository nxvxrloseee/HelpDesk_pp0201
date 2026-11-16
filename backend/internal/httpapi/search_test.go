package httpapi_test

import (
	"fmt"
	"net/url"
	"testing"
)

func TestTicketSearchFilters(t *testing.T) {
	srv, pool := setup(t)
	owner := newClient(t, srv)
	register(t, owner, "owner@mail.ru")
	first := createTicket(t, owner, "Принтер 100%_готов")
	second := owner.do("POST", "/api/tickets", map[string]any{"title": "ПРИНТЕР в офисе", "description": "Проверка поиска заявок по фильтрам", "categoryId": 2, "priority": "low"})
	expect(t, second, 201)
	other := newClient(t, srv)
	register(t, other, "other@mail.ru")
	hidden := createTicket(t, other, "Принтер чужого пользователя")
	admin := loginAdmin(t, srv, pool)
	expect(t, admin.do("PATCH", fmt.Sprintf("/api/tickets/%v", first.Body["id"]), map[string]string{"status": "in_progress"}), 200)
	cases := []struct {
		query string
		count int
	}{
		{"q=" + url.QueryEscape("принтер"), 2},
		{"q=" + url.QueryEscape("100%_"), 1},
		{"q=" + url.QueryEscape("%' OR 1=1 --"), 0},
		{"q=" + url.QueryEscape(fmt.Sprintf("#%v", first.Body["id"])), 1},
		{"q=" + url.QueryEscape(fmt.Sprint(hidden.Body["id"])), 0},
		{"q=принтер&status=in_progress&category=1&priority=high", 1},
		{"q=принтер&status=in_progress&category=2&priority=high", 0},
		{"priority=low", 1}, {"category=999", 0}, {"status=closed", 0},
	}
	for _, tc := range cases {
		t.Run(tc.query, func(t *testing.T) {
			r := owner.do("GET", "/api/tickets?"+tc.query, nil)
			expect(t, r, 200)
			if len(r.List) != tc.count {
				t.Fatalf("получено %d, ожидалось %d: %v", len(r.List), tc.count, r.List)
			}
		})
	}
	for _, q := range []string{"status=lost", "priority=urgent", "category=-1", "category=abc", "category=999999", "sort=DROP"} {
		expect(t, owner.do("GET", "/api/tickets?"+q, nil), 422)
	}
	for _, tc := range []struct {
		sort  string
		first any
	}{{"created_asc", first.Body["id"]}, {"created_desc", second.Body["id"]}} {
		r := owner.do("GET", "/api/tickets?sort="+tc.sort, nil)
		expect(t, r, 200)
		if r.List[0].(map[string]any)["id"] != tc.first {
			t.Fatal(r.List)
		}
	}
	r := admin.do("GET", "/api/tickets?q=принтер", nil)
	expect(t, r, 200)
	if len(r.List) != 3 {
		t.Fatal(r.List)
	}
	expect(t, newClient(t, srv).do("GET", "/api/tickets?q=принтер", nil), 401)
}
