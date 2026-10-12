package httpapi_test

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"testing"

	"helpdesk/internal/db"
	"helpdesk/internal/httpapi"
	"helpdesk/internal/tickets"
)

func newServer(t *testing.T) http.Handler {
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
	if _, err := db.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}
	return httpapi.New(pool)
}

func get(t *testing.T, h http.Handler, path string) *httptest.ResponseRecorder {
	t.Helper()
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, path, nil))
	return rec
}

func TestHealth(t *testing.T) {
	rec := get(t, newServer(t), "/api/health")
	if rec.Code != http.StatusOK {
		t.Fatalf("код = %d, тело = %s", rec.Code, rec.Body)
	}
}

func TestCategories(t *testing.T) {
	rec := get(t, newServer(t), "/api/categories")
	if rec.Code != http.StatusOK {
		t.Fatalf("код = %d, тело = %s", rec.Code, rec.Body)
	}
	if ct := rec.Header().Get("Content-Type"); ct != "application/json; charset=utf-8" {
		t.Errorf("Content-Type = %q", ct)
	}
	var cats []tickets.Category
	if err := json.Unmarshal(rec.Body.Bytes(), &cats); err != nil {
		t.Fatal(err)
	}
	if len(cats) != 5 || cats[0].Name != "Техническая проблема" {
		t.Errorf("категории = %+v", cats)
	}
}

func TestUnknownAPIPath(t *testing.T) {
	rec := get(t, newServer(t), "/api/no-such-thing")
	if rec.Code != http.StatusNotFound {
		t.Fatalf("код = %d", rec.Code)
	}
	var body map[string]string
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil || body["error"] == "" {
		t.Errorf("ожидалась JSON-ошибка, тело = %s", rec.Body)
	}
}
