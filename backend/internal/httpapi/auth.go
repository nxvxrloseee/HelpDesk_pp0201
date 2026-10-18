package httpapi

import (
	"errors"
	"net/http"
	"strconv"
	"strings"

	"helpdesk/internal/auth"
	"helpdesk/internal/users"
)

const msgEmailTaken = "Этот email уже зарегистрирован"

// POST /api/auth/register — регистрация. Роль всегда user: стать администратором так нельзя.
func (s *Server) register(w http.ResponseWriter, r *http.Request) {
	var in struct {
		FullName string `json:"fullName"`
		Email    string `json:"email"`
		Password string `json:"password"`
	}
	if !decodeJSON(w, r, &in) {
		return
	}
	in.FullName = strings.TrimSpace(in.FullName)
	in.Email = users.NormalizeEmail(in.Email)

	f := users.Fields{}
	users.ValidateName(f, in.FullName)
	users.ValidateEmail(f, in.Email)
	users.ValidatePassword(f, "password", in.Password)
	if !s.checkEmailFree(w, r, f, in.Email, 0) {
		return
	}
	if !f.Empty() {
		writeFields(w, f)
		return
	}

	hash, err := auth.HashPassword(in.Password)
	if err != nil {
		internalError(w, r, err)
		return
	}
	u, err := users.Create(r.Context(), s.db, in.Email, in.FullName, hash, users.RoleUser)
	if errors.Is(err, users.ErrEmailTaken) {
		writeFields(w, users.Fields{"email": msgEmailTaken})
		return
	}
	if err != nil {
		internalError(w, r, err)
		return
	}
	if !s.startSession(w, r, u.ID) {
		return
	}
	writeJSON(w, http.StatusCreated, u)
}

// POST /api/auth/login — вход по email и паролю.
func (s *Server) login(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Email    string `json:"email"`
		Password string `json:"password"`
	}
	if !decodeJSON(w, r, &in) {
		return
	}
	u, hash, err := users.ByEmailWithHash(r.Context(), s.db, users.NormalizeEmail(in.Email))
	if err != nil && !errors.Is(err, users.ErrNotFound) {
		internalError(w, r, err)
		return
	}
	// Одинаковый ответ и одинаковое время для «нет такого email» и «неверный пароль»:
	// по ответу нельзя узнать, зарегистрирован ли адрес.
	if !auth.CheckPasswordOrDummy(hash, in.Password) {
		writeError(w, http.StatusUnauthorized, "Неверный email или пароль")
		return
	}
	if !s.startSession(w, r, u.ID) {
		return
	}
	writeJSON(w, http.StatusOK, u)
}

// POST /api/auth/logout — выход: сессия удаляется в БД, cookie стирается.
// Работает и без действующей сессии, чтобы «Выйти» никогда не выдавал ошибку.
func (s *Server) logout(w http.ResponseWriter, r *http.Request) {
	if c, err := r.Cookie(auth.CookieName); err == nil && c.Value != "" {
		if err := auth.DeleteSession(r.Context(), s.db, c.Value); err != nil {
			internalError(w, r, err)
			return
		}
	}
	auth.ClearCookie(w, s.opts.CookieSecure)
	w.WriteHeader(http.StatusNoContent)
}

// checkEmailFree добавляет в f ошибку «email занят», если адрес корректен, но уже используется.
// Возвращает false, только если запрос к БД упал (ответ уже записан).
func (s *Server) checkEmailFree(w http.ResponseWriter, r *http.Request, f users.Fields, email string, exceptID int64) bool {
	if _, bad := f["email"]; bad {
		return true
	}
	taken, err := users.EmailTaken(r.Context(), s.db, email, exceptID)
	if err != nil {
		internalError(w, r, err)
		return false
	}
	if taken {
		f["email"] = msgEmailTaken
	}
	return true
}

func (s *Server) startSession(w http.ResponseWriter, r *http.Request, userID int64) bool {
	token, err := auth.CreateSession(r.Context(), s.db, userID)
	if err != nil {
		internalError(w, r, err)
		return false
	}
	auth.SetCookie(w, token, s.opts.CookieSecure)
	return true
}

// GET /api/me — текущий пользователь (интерфейс вызывает при загрузке, чтобы узнать, вошёл ли он).
func (s *Server) me(w http.ResponseWriter, _ *http.Request, u users.User) {
	writeJSON(w, http.StatusOK, u)
}

// PATCH /api/me — изменение профиля.
func (s *Server) updateMe(w http.ResponseWriter, r *http.Request, u users.User) {
	var in struct {
		FullName string `json:"fullName"`
		Email    string `json:"email"`
		Phone    string `json:"phone"`
	}
	if !decodeJSON(w, r, &in) {
		return
	}
	in.FullName = strings.TrimSpace(in.FullName)
	in.Email = users.NormalizeEmail(in.Email)
	in.Phone = strings.TrimSpace(in.Phone)

	f := users.Fields{}
	users.ValidateName(f, in.FullName)
	users.ValidateEmail(f, in.Email)
	users.ValidatePhone(f, in.Phone)
	if !s.checkEmailFree(w, r, f, in.Email, u.ID) {
		return
	}
	if !f.Empty() {
		writeFields(w, f)
		return
	}
	var phone *string
	if in.Phone != "" {
		phone = &in.Phone
	}
	updated, err := users.UpdateProfile(r.Context(), s.db, u.ID, in.Email, in.FullName, phone)
	if errors.Is(err, users.ErrEmailTaken) {
		writeFields(w, users.Fields{"email": msgEmailTaken})
		return
	}
	if err != nil {
		internalError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, updated)
}

// PUT /api/me/password — смена пароля. Остальные входы пользователя завершаются,
// текущий остаётся: если пароль сменили из-за утечки, украденные сессии перестанут работать.
func (s *Server) changePassword(w http.ResponseWriter, r *http.Request, u users.User) {
	var in struct {
		OldPassword string `json:"oldPassword"`
		NewPassword string `json:"newPassword"`
	}
	if !decodeJSON(w, r, &in) {
		return
	}
	hash, err := users.PasswordHash(r.Context(), s.db, u.ID)
	if err != nil {
		internalError(w, r, err)
		return
	}
	f := users.Fields{}
	if !auth.CheckPassword(hash, in.OldPassword) {
		f["oldPassword"] = "Неверный текущий пароль"
	}
	users.ValidatePassword(f, "newPassword", in.NewPassword)
	if !f.Empty() {
		writeFields(w, f)
		return
	}
	newHash, err := auth.HashPassword(in.NewPassword)
	if err != nil {
		internalError(w, r, err)
		return
	}
	if err := users.UpdatePassword(r.Context(), s.db, u.ID, newHash); err != nil {
		internalError(w, r, err)
		return
	}
	c, _ := r.Cookie(auth.CookieName) // есть: authed уже проверил сессию
	if err := auth.DeleteOtherSessions(r.Context(), s.db, u.ID, c.Value); err != nil {
		internalError(w, r, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// GET /api/admin/users/{id} — данные пользователя для администратора.
func (s *Server) adminUser(w http.ResponseWriter, r *http.Request, _ users.User) {
	id, err := strconv.ParseInt(r.PathValue("id"), 10, 64)
	if err != nil {
		writeError(w, http.StatusNotFound, "Пользователь не найден")
		return
	}
	u, err := users.ByID(r.Context(), s.db, id)
	if errors.Is(err, users.ErrNotFound) {
		writeError(w, http.StatusNotFound, "Пользователь не найден")
		return
	}
	if err != nil {
		internalError(w, r, err)
		return
	}
	n, err := users.TicketCount(r.Context(), s.db, id)
	if err != nil {
		internalError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, struct {
		users.User
		TicketCount int `json:"ticketCount"`
	}{u, n})
}
