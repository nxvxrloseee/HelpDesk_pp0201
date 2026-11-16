package httpapi

import (
	"errors"
	"helpdesk/internal/tickets"
	"helpdesk/internal/users"
	"net/http"
	"strconv"
	"strings"
	"unicode/utf8"
)

func (s *Server) listComments(w http.ResponseWriter, r *http.Request, u users.User) {
	t, ok := s.ticketFor(w, r, u)
	if !ok {
		return
	}
	list, err := tickets.ListComments(r.Context(), s.db, t.ID)
	if err != nil {
		internalError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, list)
}
func (s *Server) addComment(w http.ResponseWriter, r *http.Request, u users.User) {
	id, err := strconv.ParseInt(r.PathValue("id"), 10, 64)
	if err != nil {
		writeError(w, 404, "Заявка не найдена")
		return
	}
	var in struct {
		Body string `json:"body"`
	}
	if !decodeJSON(w, r, &in) {
		return
	}
	in.Body = strings.TrimSpace(in.Body)
	if n := utf8.RuneCountInString(in.Body); n < 1 || n > 5000 {
		writeFields(w, users.Fields{"body": "Сообщение должно содержать от 1 до 5000 символов"})
		return
	}
	c, err := tickets.AddComment(r.Context(), s.db, id, u.ID, u.Role == users.RoleAdmin, in.Body)
	if errors.Is(err, tickets.ErrNotFound) {
		writeError(w, 404, "Заявка не найдена")
		return
	}
	if errors.Is(err, tickets.ErrClosed) {
		writeError(w, 409, "Заявка закрыта, комментарии недоступны")
		return
	}
	if err != nil {
		internalError(w, r, err)
		return
	}
	writeJSON(w, http.StatusCreated, c)
}
