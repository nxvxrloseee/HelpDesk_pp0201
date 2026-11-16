package httpapi

import (
	"helpdesk/internal/tickets"
	"helpdesk/internal/users"
	"net/http"
)

func (s *Server) stats(w http.ResponseWriter, r *http.Request, _ users.User) {
	stats, err := tickets.GetStats(r.Context(), s.db)
	if err != nil {
		internalError(w, r, err)
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	writeJSON(w, http.StatusOK, stats)
}
