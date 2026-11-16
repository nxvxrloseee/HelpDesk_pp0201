package httpapi_test

import (
	"fmt"
	"testing"
)

func TestAdminStats(t *testing.T) {
	srv, pool := setup(t)
	expect(t, newClient(t, srv).do("GET", "/api/admin/stats", nil), 401)
	owner := newClient(t, srv)
	register(t, owner, "stats@mail.ru")
	expect(t, owner.do("GET", "/api/admin/stats", nil), 403)
	admin := loginAdmin(t, srv, pool)
	zero := admin.do("GET", "/api/admin/stats", nil)
	expect(t, zero, 200)
	for _, key := range []string{"total", "new", "inProgress", "done", "closed", "high", "critical"} {
		if zero.Body[key] != float64(0) {
			t.Fatal(zero.Body)
		}
	}
	statuses := []string{"new", "accepted", "in_progress", "waiting", "done", "closed"}
	for i, status := range statuses {
		tk := createTicket(t, owner, fmt.Sprintf("Заявка статистики %d", i))
		priority := "low"
		if i == 0 || i == 5 {
			priority = "high"
		}
		if i == 2 {
			priority = "critical"
		}
		expect(t, admin.do("PATCH", fmt.Sprintf("/api/tickets/%v", tk.Body["id"]), map[string]string{"status": status, "priority": priority}), 200)
	}
	r := admin.do("GET", "/api/admin/stats", nil)
	expect(t, r, 200)
	for key, want := range map[string]float64{"total": 6, "new": 1, "inProgress": 1, "done": 1, "closed": 1, "high": 2, "critical": 1} {
		if r.Body[key] != want {
			t.Fatalf("%s = %v, ожидалось %v", key, r.Body[key], want)
		}
	}
	if r.Header.Get("Cache-Control") != "no-store" {
		t.Fatal(r.Header)
	}
	tk := createTicket(t, owner, "Новая заявка после сводки")
	changed := admin.do("GET", "/api/admin/stats", nil)
	if changed.Body["total"] != float64(7) || changed.Body["new"] != float64(2) {
		t.Fatal(changed.Body)
	}
	expect(t, admin.do("PATCH", fmt.Sprintf("/api/tickets/%v", tk.Body["id"]), map[string]string{"status": "closed", "priority": "critical"}), 200)
	changed = admin.do("GET", "/api/admin/stats", nil)
	if changed.Body["new"] != float64(1) || changed.Body["closed"] != float64(2) || changed.Body["critical"] != float64(2) {
		t.Fatal(changed.Body)
	}
}
