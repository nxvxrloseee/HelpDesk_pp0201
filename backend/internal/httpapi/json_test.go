package httpapi_test

import (
	"io"
	"net/http"
	"strings"
	"testing"
)

func TestJSONBodyMustBeSingleObject(t *testing.T) {
	srv, _ := setup(t)
	c := newClient(t, srv)
	register(t, c, "json@mail.ru")
	for _, body := range []string{`null`, `[]`, `{} {}`, `{"title":"Название","description":"Описание достаточно длинное","categoryId":1,"priority":"low"} garbage`, `{} ` + strings.Repeat(" ", 1<<20)} {
		req, _ := http.NewRequest("POST", srv.URL+"/api/tickets", strings.NewReader(body))
		req.Header.Set("Content-Type", "application/json")
		r, err := c.http.Do(req)
		if err != nil {
			t.Fatal(err)
		}
		io.Copy(io.Discard, r.Body)
		r.Body.Close()
		if r.StatusCode != 400 && r.StatusCode != 413 {
			t.Fatalf("неправильное тело принято, код %d", r.StatusCode)
		}
	}
	if r := c.do("GET", "/api/tickets", nil); len(r.List) != 0 {
		t.Fatal("ошибочные запросы сохранили заявки")
	}
}
