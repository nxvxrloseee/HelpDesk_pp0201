package httpapi

import (
	"errors"
	"net/http"
	"strconv"
	"strings"

	"helpdesk/internal/tickets"
	"helpdesk/internal/users"
)

// GET /api/tickets — пользователь видит свои заявки, администратор — все.
func (s *Server) listTickets(w http.ResponseWriter, r *http.Request, u users.User) {
	owner := u.ID
	if u.Role == users.RoleAdmin {
		owner = 0
	}
	q := r.URL.Query()
	f := tickets.Filter{Query: strings.TrimSpace(q.Get("q")), Status: tickets.Status(q.Get("status")), Priority: tickets.Priority(q.Get("priority"))}
	fields := users.Fields{}
	if f.Status != "" && !f.Status.Valid() {
		fields["status"] = "Неизвестный статус"
	}
	if f.Priority != "" && !f.Priority.Valid() {
		fields["priority"] = "Неизвестный приоритет"
	}
	if raw := q.Get("category"); raw != "" {
		n, e := strconv.ParseInt(raw, 10, 16)
		if e != nil || n < 1 {
			fields["category"] = "Некорректная категория"
		} else {
			f.CategoryID = int16(n)
		}
	}
	switch q.Get("sort") {
	case "", "created_desc":
	case "created_asc":
		f.OldestFirst = true
	default:
		fields["sort"] = "Неизвестный порядок сортировки"
	}
	if len([]rune(f.Query)) > 200 {
		fields["q"] = "Поисковый запрос не длиннее 200 символов"
	}
	// Номер ищется точно; если ввод не число, остаётся поиск буквальной подстроки.
	if number, err := strconv.ParseInt(strings.TrimPrefix(f.Query, "#"), 10, 64); err == nil && number > 0 {
		f.Number = number
	}
	if !fields.Empty() {
		writeFields(w, fields)
		return
	}
	list, err := tickets.List(r.Context(), s.db, owner, f)
	if err != nil {
		internalError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, list)
}

// POST /api/tickets — новая заявка. Создают их пользователи; администратор их обрабатывает.
func (s *Server) createTicket(w http.ResponseWriter, r *http.Request, u users.User) {
	if u.Role != users.RoleUser {
		writeError(w, http.StatusForbidden, "Заявки создают пользователи")
		return
	}
	var in tickets.NewTicket
	if !decodeJSON(w, r, &in) {
		return
	}
	in.Title = strings.TrimSpace(in.Title)
	in.Description = strings.TrimSpace(in.Description)

	f, err := in.Validate(r.Context(), s.db)
	if err != nil {
		internalError(w, r, err)
		return
	}
	if !f.Empty() {
		writeFields(w, f)
		return
	}
	t, err := tickets.Create(r.Context(), s.db, u.ID, in)
	if err != nil {
		internalError(w, r, err)
		return
	}
	writeJSON(w, http.StatusCreated, t)
}

// GET /api/tickets/{id} — заявка и её автор. Чужая заявка для пользователя «не найдена»,
// а не «запрещена»: так нельзя перебором номеров узнать, какие заявки существуют.
func (s *Server) getTicket(w http.ResponseWriter, r *http.Request, u users.User) {
	t, ok := s.ticketFor(w, r, u)
	if !ok {
		return
	}
	author, err := users.ByID(r.Context(), s.db, t.UserID)
	if err != nil {
		internalError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"ticket": t, "author": author})
}

// ticketFor загружает заявку из пути запроса, если пользователь имеет к ней доступ (автор или администратор).
// При false ответ уже записан.
func (s *Server) ticketFor(w http.ResponseWriter, r *http.Request, u users.User) (tickets.Ticket, bool) {
	id, err := strconv.ParseInt(r.PathValue("id"), 10, 64)
	if err != nil {
		writeError(w, http.StatusNotFound, "Заявка не найдена")
		return tickets.Ticket{}, false
	}
	t, err := tickets.ByID(r.Context(), s.db, id)
	if errors.Is(err, tickets.ErrNotFound) || (err == nil && u.Role != users.RoleAdmin && t.UserID != u.ID) {
		writeError(w, http.StatusNotFound, "Заявка не найдена")
		return tickets.Ticket{}, false
	}
	if err != nil {
		internalError(w, r, err)
		return tickets.Ticket{}, false
	}
	return t, true
}

// PATCH /api/tickets/{id} — администратор меняет статус и/или приоритет, закрывает заявку.
// Любой статус можно выставить вручную (docs/design.md, раздел 4): например, закрыть дубликат
// или вернуть в работу закрытую по ошибке заявку.
func (s *Server) updateTicket(w http.ResponseWriter, r *http.Request, _ users.User) {
	id, err := strconv.ParseInt(r.PathValue("id"), 10, 64)
	if err != nil {
		writeError(w, http.StatusNotFound, "Заявка не найдена")
		return
	}
	var in tickets.Patch
	if !decodeJSON(w, r, &in) {
		return
	}
	if f := in.Validate(); !f.Empty() {
		writeFields(w, f)
		return
	}
	t, err := tickets.Update(r.Context(), s.db, id, in)
	if errors.Is(err, tickets.ErrNotFound) {
		writeError(w, http.StatusNotFound, "Заявка не найдена")
		return
	}
	if err != nil {
		internalError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, t)
}
