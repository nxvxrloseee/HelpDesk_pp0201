// Package httpapi — REST API сервера: маршруты, обработчики, JSON-ответы.
package httpapi

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"helpdesk/internal/auth"
	"helpdesk/internal/tickets"
	"helpdesk/internal/users"
)

type Options struct {
	CookieSecure bool // ставить cookie с флагом Secure (сервер за HTTPS)
}

type Server struct {
	db   *pgxpool.Pool
	opts Options
}

func New(db *pgxpool.Pool, opts Options) http.Handler {
	s := &Server{db: db, opts: opts}
	mux := http.NewServeMux()

	// Открытые маршруты.
	mux.HandleFunc("GET /api/health", s.health)
	mux.HandleFunc("POST /api/auth/register", s.register)
	mux.HandleFunc("POST /api/auth/login", s.login)
	mux.HandleFunc("POST /api/auth/logout", s.logout)

	// Только для вошедших.
	mux.HandleFunc("GET /api/me", s.authed(s.me))
	mux.HandleFunc("PATCH /api/me", s.authed(s.updateMe))
	mux.HandleFunc("PUT /api/me/password", s.authed(s.changePassword))
	mux.HandleFunc("GET /api/categories", s.authed(s.listCategories))
	mux.HandleFunc("GET /api/tickets", s.authed(s.listTickets))
	mux.HandleFunc("POST /api/tickets", s.authed(s.createTicket))
	mux.HandleFunc("GET /api/tickets/{id}", s.authed(s.getTicket))
	mux.HandleFunc("GET /api/tickets/{id}/comments", s.authed(s.listComments))
	mux.HandleFunc("POST /api/tickets/{id}/comments", s.authed(s.addComment))

	// Только для администратора.
	mux.HandleFunc("PATCH /api/tickets/{id}", s.adminOnly(s.updateTicket))
	mux.HandleFunc("GET /api/admin/users/{id}", s.adminOnly(s.adminUser))
	mux.HandleFunc("GET /api/admin/stats", s.adminOnly(s.stats))

	// Всё остальное под /api — JSON 404, а не стандартная текстовая страница.
	mux.HandleFunc("/api/", func(w http.ResponseWriter, r *http.Request) {
		writeError(w, http.StatusNotFound, "Не найдено")
	})

	return logRequests(mux)
}

// authedHandler получает уже проверенного пользователя — обработчику не нужно думать о сессиях.
type authedHandler func(w http.ResponseWriter, r *http.Request, u users.User)

// authed пропускает запрос дальше, только если в cookie действующая сессия; иначе 401.
func (s *Server) authed(h authedHandler) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		u, err := s.currentUser(r)
		if errors.Is(err, auth.ErrNoSession) || errors.Is(err, users.ErrNotFound) {
			writeError(w, http.StatusUnauthorized, "Требуется вход в систему")
			return
		}
		if err != nil {
			internalError(w, r, err)
			return
		}
		h(w, r, u)
	}
}

// adminOnly — как authed, но вошедший обычный пользователь получает 403.
func (s *Server) adminOnly(h authedHandler) http.HandlerFunc {
	return s.authed(func(w http.ResponseWriter, r *http.Request, u users.User) {
		if u.Role != users.RoleAdmin {
			writeError(w, http.StatusForbidden, "Доступно только администратору")
			return
		}
		h(w, r, u)
	})
}

func (s *Server) currentUser(r *http.Request) (users.User, error) {
	c, err := r.Cookie(auth.CookieName)
	if err != nil || c.Value == "" {
		return users.User{}, auth.ErrNoSession
	}
	id, err := auth.UserIDBySession(r.Context(), s.db, c.Value)
	if err != nil {
		return users.User{}, err
	}
	return users.ByID(r.Context(), s.db, id)
}

// health показывает, что сервер жив и база отвечает.
func (s *Server) health(w http.ResponseWriter, r *http.Request) {
	ctx, cancel := context.WithTimeout(r.Context(), 2*time.Second)
	defer cancel()
	if err := s.db.Ping(ctx); err != nil {
		slog.Error("база недоступна", "err", err)
		writeJSON(w, http.StatusServiceUnavailable, map[string]string{"status": "error", "db": "unavailable"})
		return
	}
	writeJSON(w, http.StatusOK, map[string]string{"status": "ok", "db": "ok"})
}

func (s *Server) listCategories(w http.ResponseWriter, r *http.Request, _ users.User) {
	cats, err := tickets.ListCategories(r.Context(), s.db)
	if err != nil {
		internalError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, cats)
}

// statusRecorder запоминает код ответа, чтобы записать его в лог.
type statusRecorder struct {
	http.ResponseWriter
	status int
}

func (r *statusRecorder) WriteHeader(code int) {
	r.status = code
	r.ResponseWriter.WriteHeader(code)
}

func logRequests(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		start := time.Now()
		rec := &statusRecorder{ResponseWriter: w, status: http.StatusOK}
		next.ServeHTTP(rec, r)
		slog.Info("запрос", "method", r.Method, "path", r.URL.Path, "status", rec.status, "dur", time.Since(start).Round(time.Microsecond))
	})
}
