package httpapi_test

import (
	"bytes"
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/http/cookiejar"
	"net/http/httptest"
	"os"
	"strings"
	"testing"

	"github.com/jackc/pgx/v5/pgxpool"

	"helpdesk/internal/auth"
	"helpdesk/internal/db"
	"helpdesk/internal/httpapi"
	"helpdesk/internal/tickets"
	"helpdesk/internal/users"
)

// Каждый тест получает чистую схему: Reset + Migrate.
// Запуск: TEST_DATABASE_URL=... go test -p 1 ./...
func setup(t *testing.T) (*httptest.Server, *pgxpool.Pool) {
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
		t.Fatal(err)
	}
	if _, err := db.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}
	srv := httptest.NewServer(httpapi.New(pool, httpapi.Options{}))
	t.Cleanup(srv.Close)
	return srv, pool
}

// client — отдельный «браузер» со своими cookie.
type client struct {
	t    *testing.T
	base string
	http *http.Client
}

func newClient(t *testing.T, srv *httptest.Server) *client {
	jar, _ := cookiejar.New(nil)
	return &client{t: t, base: srv.URL, http: &http.Client{Jar: jar}}
}

type response struct {
	Status int
	Body   map[string]any
	List   []any // ответ-массив (списки)
	Header http.Header
}

func (c *client) do(method, path string, body any) response {
	c.t.Helper()
	var rd io.Reader
	if body != nil {
		b, _ := json.Marshal(body)
		rd = bytes.NewReader(b)
	}
	req, _ := http.NewRequest(method, c.base+path, rd)
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	res, err := c.http.Do(req)
	if err != nil {
		c.t.Fatal(err)
	}
	defer res.Body.Close()
	raw, _ := io.ReadAll(res.Body)
	out := response{Status: res.StatusCode, Header: res.Header}
	if len(raw) > 0 && raw[0] == '{' {
		_ = json.Unmarshal(raw, &out.Body)
	}
	if len(raw) > 0 && raw[0] == '[' {
		_ = json.Unmarshal(raw, &out.List)
	}
	return out
}

func expect(t *testing.T, r response, status int) {
	t.Helper()
	if r.Status != status {
		t.Fatalf("код ответа = %d, ожидался %d; тело: %v", r.Status, status, r.Body)
	}
}

func field(r response, name string) string {
	f, _ := r.Body["fields"].(map[string]any)
	s, _ := f[name].(string)
	return s
}

const pwd = "secret123"

func register(t *testing.T, c *client, email string) response {
	t.Helper()
	r := c.do("POST", "/api/auth/register", map[string]string{"fullName": "Анна Петрова", "email": email, "password": pwd})
	expect(t, r, http.StatusCreated)
	return r
}

func TestHealth(t *testing.T) {
	srv, _ := setup(t)
	expect(t, newClient(t, srv).do("GET", "/api/health", nil), http.StatusOK)
}

func TestRegisterLoginLogout(t *testing.T) {
	srv, _ := setup(t)
	c := newClient(t, srv)

	r := register(t, c, "anna@mail.ru")
	if r.Body["role"] != "user" || r.Body["fullName"] != "Анна Петрова" {
		t.Fatalf("регистрация вернула %v", r.Body)
	}
	if _, leaked := r.Body["passwordHash"]; leaked {
		t.Fatal("хеш пароля попал в ответ")
	}
	cookie := r.Header.Get("Set-Cookie")
	for _, attr := range []string{auth.CookieName + "=", "HttpOnly", "SameSite=Lax", "Path=/"} {
		if !strings.Contains(cookie, attr) {
			t.Errorf("в cookie нет %q: %s", attr, cookie)
		}
	}

	expect(t, c.do("GET", "/api/me", nil), http.StatusOK) // после регистрации уже вошли
	expect(t, c.do("POST", "/api/auth/logout", nil), http.StatusNoContent)
	expect(t, c.do("GET", "/api/me", nil), http.StatusUnauthorized)

	r = c.do("POST", "/api/auth/login", map[string]string{"email": "ANNA@mail.ru", "password": pwd})
	expect(t, r, http.StatusOK) // email без учёта регистра
	me := c.do("GET", "/api/me", nil)
	expect(t, me, http.StatusOK)
	if me.Body["email"] != "anna@mail.ru" {
		t.Errorf("me = %v", me.Body)
	}
}

func TestRegisterValidation(t *testing.T) {
	srv, _ := setup(t)
	c := newClient(t, srv)

	r := c.do("POST", "/api/auth/register", map[string]string{"fullName": "Я", "email": "not-an-email", "password": "abc"})
	expect(t, r, http.StatusUnprocessableEntity)
	for _, f := range []string{"fullName", "email", "password"} {
		if field(r, f) == "" {
			t.Errorf("нет ошибки для поля %s: %v", f, r.Body)
		}
	}

	r = c.do("POST", "/api/auth/register", map[string]string{"fullName": "Анна", "email": "a@mail.ru", "password": "onlyletters"})
	expect(t, r, http.StatusUnprocessableEntity)
	if !strings.Contains(field(r, "password"), "буквы и цифры") {
		t.Errorf("ошибка пароля = %q", field(r, "password"))
	}
}

func TestRegisterDuplicateEmail(t *testing.T) {
	srv, _ := setup(t)
	register(t, newClient(t, srv), "anna@mail.ru")
	r := newClient(t, srv).do("POST", "/api/auth/register", map[string]string{"fullName": "Двойник", "email": "Anna@Mail.ru", "password": pwd})
	expect(t, r, http.StatusUnprocessableEntity)
	if field(r, "email") != "Этот email уже зарегистрирован" {
		t.Errorf("ошибка email = %q", field(r, "email"))
	}

	// Занятый email показывается сразу вместе с другими ошибками, а не после их исправления.
	r = newClient(t, srv).do("POST", "/api/auth/register", map[string]string{"fullName": "Двойник", "email": "anna@mail.ru", "password": "onlyletters"})
	expect(t, r, http.StatusUnprocessableEntity)
	if field(r, "email") == "" || field(r, "password") == "" {
		t.Errorf("ожидались ошибки email и пароля одновременно: %v", r.Body)
	}
}

// Попытка передать роль при регистрации отклоняется целиком — лишние поля запрещены.
func TestRegisterCannotChooseRole(t *testing.T) {
	srv, _ := setup(t)
	r := newClient(t, srv).do("POST", "/api/auth/register",
		map[string]string{"fullName": "Хакер", "email": "h@mail.ru", "password": pwd, "role": "admin"})
	expect(t, r, http.StatusBadRequest)
}

func TestLoginWrongCredentials(t *testing.T) {
	srv, _ := setup(t)
	register(t, newClient(t, srv), "anna@mail.ru")

	wrongPwd := newClient(t, srv).do("POST", "/api/auth/login", map[string]string{"email": "anna@mail.ru", "password": "wrong1234"})
	noUser := newClient(t, srv).do("POST", "/api/auth/login", map[string]string{"email": "nobody@mail.ru", "password": pwd})
	expect(t, wrongPwd, http.StatusUnauthorized)
	expect(t, noUser, http.StatusUnauthorized)
	if wrongPwd.Body["error"] != noUser.Body["error"] {
		t.Errorf("ответы различаются — можно узнать, зарегистрирован ли email: %v / %v", wrongPwd.Body, noUser.Body)
	}
}

func TestSecretsStoredHashed(t *testing.T) {
	srv, pool := setup(t)
	c := newClient(t, srv)
	r := register(t, c, "anna@mail.ru")
	ctx := context.Background()

	var hash string
	if err := pool.QueryRow(ctx, `SELECT password_hash FROM users WHERE email = 'anna@mail.ru'`).Scan(&hash); err != nil {
		t.Fatal(err)
	}
	if !strings.HasPrefix(hash, "$2a$12$") || strings.Contains(hash, pwd) {
		t.Errorf("пароль хранится не как bcrypt-хеш: %q", hash)
	}

	token := strings.TrimPrefix(strings.Split(r.Header.Get("Set-Cookie"), ";")[0], auth.CookieName+"=")
	var stored []byte
	if err := pool.QueryRow(ctx, `SELECT token_hash FROM sessions`).Scan(&stored); err != nil {
		t.Fatal(err)
	}
	if len(stored) != 32 || bytes.Contains(stored, []byte(token)) {
		t.Errorf("в БД должен лежать SHA-256 токена, а не сам токен")
	}
}

func TestRoles(t *testing.T) {
	srv, pool := setup(t)
	if _, err := users.EnsureAdmin(context.Background(), pool, auth.HashPassword, "admin@mail.ru", pwd, "Админ"); err != nil {
		t.Fatal(err)
	}
	expect(t, newClient(t, srv).do("GET", "/api/admin/users/1", nil), http.StatusUnauthorized)

	user := newClient(t, srv)
	register(t, user, "anna@mail.ru")
	expect(t, user.do("GET", "/api/admin/users/1", nil), http.StatusForbidden)

	admin := newClient(t, srv)
	r := admin.do("POST", "/api/auth/login", map[string]string{"email": "admin@mail.ru", "password": pwd})
	expect(t, r, http.StatusOK)
	if r.Body["role"] != "admin" {
		t.Fatalf("роль администратора = %v", r.Body["role"])
	}
	u := admin.do("GET", "/api/admin/users/2", nil)
	expect(t, u, http.StatusOK)
	if u.Body["email"] != "anna@mail.ru" || u.Body["ticketCount"] != float64(0) {
		t.Errorf("данные пользователя = %v", u.Body)
	}
	expect(t, admin.do("GET", "/api/admin/users/999", nil), http.StatusNotFound)
}

func TestUpdateProfile(t *testing.T) {
	srv, _ := setup(t)
	register(t, newClient(t, srv), "taken@mail.ru")
	c := newClient(t, srv)
	register(t, c, "anna@mail.ru")

	r := c.do("PATCH", "/api/me", map[string]string{"fullName": "Анна Сидорова", "email": "anna@mail.ru", "phone": "+7 900 123-45-67"})
	expect(t, r, http.StatusOK)
	if r.Body["fullName"] != "Анна Сидорова" || r.Body["phone"] != "+7 900 123-45-67" {
		t.Errorf("профиль = %v", r.Body)
	}

	r = c.do("PATCH", "/api/me", map[string]string{"fullName": "Анна", "email": "TAKEN@mail.ru", "phone": "звоните"})
	expect(t, r, http.StatusUnprocessableEntity)
	if field(r, "phone") == "" {
		t.Errorf("нет ошибки телефона: %v", r.Body)
	}

	r = c.do("PATCH", "/api/me", map[string]string{"fullName": "Анна", "email": "TAKEN@mail.ru", "phone": ""})
	expect(t, r, http.StatusUnprocessableEntity)
	if field(r, "email") != "Этот email уже зарегистрирован" {
		t.Errorf("ошибка email = %v", r.Body)
	}
}

func TestChangePasswordEndsOtherSessions(t *testing.T) {
	srv, _ := setup(t)
	laptop := newClient(t, srv)
	register(t, laptop, "anna@mail.ru")
	phone := newClient(t, srv)
	expect(t, phone.do("POST", "/api/auth/login", map[string]string{"email": "anna@mail.ru", "password": pwd}), http.StatusOK)

	r := laptop.do("PUT", "/api/me/password", map[string]string{"oldPassword": "wrong1234", "newPassword": "short"})
	expect(t, r, http.StatusUnprocessableEntity)
	if field(r, "oldPassword") == "" || field(r, "newPassword") == "" {
		t.Errorf("ожидались ошибки обоих полей: %v", r.Body)
	}

	expect(t, laptop.do("PUT", "/api/me/password", map[string]string{"oldPassword": pwd, "newPassword": "newsecret456"}), http.StatusNoContent)
	expect(t, laptop.do("GET", "/api/me", nil), http.StatusOK)          // текущий вход остаётся
	expect(t, phone.do("GET", "/api/me", nil), http.StatusUnauthorized) // другие завершены

	expect(t, newClient(t, srv).do("POST", "/api/auth/login", map[string]string{"email": "anna@mail.ru", "password": pwd}), http.StatusUnauthorized)
	expect(t, newClient(t, srv).do("POST", "/api/auth/login", map[string]string{"email": "anna@mail.ru", "password": "newsecret456"}), http.StatusOK)
}

// Запрос не в JSON отклоняется — так HTML-форма с чужого сайта не сможет отправить вход/регистрацию.
func TestRequiresJSON(t *testing.T) {
	srv, _ := setup(t)
	res, err := http.Post(srv.URL+"/api/auth/login", "application/x-www-form-urlencoded", strings.NewReader("email=a&password=b"))
	if err != nil {
		t.Fatal(err)
	}
	res.Body.Close()
	if res.StatusCode != http.StatusUnsupportedMediaType {
		t.Errorf("код = %d, ожидался 415", res.StatusCode)
	}
}

func TestCategories(t *testing.T) {
	srv, _ := setup(t)
	c := newClient(t, srv)
	expect(t, c.do("GET", "/api/categories", nil), http.StatusUnauthorized)

	register(t, c, "anna@mail.ru")
	res, err := c.http.Get(srv.URL + "/api/categories")
	if err != nil {
		t.Fatal(err)
	}
	defer res.Body.Close()
	var cats []tickets.Category
	if err := json.NewDecoder(res.Body).Decode(&cats); err != nil {
		t.Fatal(err)
	}
	if len(cats) != 5 || cats[0].Name != "Техническая проблема" {
		t.Errorf("категории = %+v", cats)
	}
}

func TestUnknownAPIPath(t *testing.T) {
	srv, _ := setup(t)
	r := newClient(t, srv).do("GET", "/api/no-such-thing", nil)
	expect(t, r, http.StatusNotFound)
	if r.Body["error"] == "" {
		t.Errorf("ожидалась JSON-ошибка: %v", r.Body)
	}
}

func TestSeedDemo(t *testing.T) {
	_, pool := setup(t)
	ctx := context.Background()
	n, err := users.SeedDemo(ctx, pool, auth.HashPassword, pwd)
	if err != nil || n != 4 {
		t.Fatalf("создано %d, ошибка %v", n, err)
	}
	if n, _ := users.SeedDemo(ctx, pool, auth.HashPassword, pwd); n != 0 {
		t.Errorf("повторный запуск создал %d пользователей", n)
	}
	var distinct, maxID int
	if err := pool.QueryRow(ctx, `SELECT count(DISTINCT password_hash), max(id) FROM users`).Scan(&distinct, &maxID); err != nil {
		t.Fatal(err)
	}
	if distinct != 4 {
		t.Errorf("различных хешей %d из 4 — соль должна быть у каждого своя", distinct)
	}
	if maxID != 4 {
		t.Errorf("max(id) = %d: повторный запуск потратил номера id", maxID)
	}
}
