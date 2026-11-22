package httpapi

import (
	"bytes"
	"encoding/json"
	"errors"
	"io"
	"log/slog"
	"mime"
	"net/http"
)

func writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	if err := json.NewEncoder(w).Encode(v); err != nil {
		slog.Error("запись JSON-ответа", "err", err)
	}
}

// Формат ошибок из docs/design.md, раздел 7: {"error": "...", "fields": {...}}.
type errorBody struct {
	Error  string            `json:"error"`
	Fields map[string]string `json:"fields,omitempty"`
}

func writeError(w http.ResponseWriter, status int, msg string) {
	writeJSON(w, status, errorBody{Error: msg})
}

// writeFields — 422 с ошибками по полям формы; интерфейс показывает их под соответствующими полями.
func writeFields(w http.ResponseWriter, fields map[string]string) {
	writeJSON(w, http.StatusUnprocessableEntity, errorBody{Error: "Проверьте введённые данные", Fields: fields})
}

// internalError пишет подробности в лог, а клиенту отдаёт общий текст — детали БД наружу не уходят.
func internalError(w http.ResponseWriter, r *http.Request, err error) {
	slog.Error("ошибка обработки запроса", "method", r.Method, "path", r.URL.Path, "err", err)
	writeError(w, http.StatusInternalServerError, "Внутренняя ошибка сервера")
}

const maxBodyBytes = 1 << 20 // 1 МБ — с запасом для любой формы

// decodeJSON читает тело запроса в dst. Требование Content-Type: application/json — часть защиты
// от CSRF: обычная HTML-форма с чужого сайта не может отправить такой запрос без разрешения CORS.
// При ошибке ответ уже записан, обработчику остаётся только выйти.
func decodeJSON(w http.ResponseWriter, r *http.Request, dst any) bool {
	mt, _, _ := mime.ParseMediaType(r.Header.Get("Content-Type"))
	if mt != "application/json" {
		writeError(w, http.StatusUnsupportedMediaType, "Ожидается JSON (Content-Type: application/json)")
		return false
	}
	reader := json.NewDecoder(http.MaxBytesReader(w, r.Body, maxBodyBytes))
	var raw json.RawMessage
	err := reader.Decode(&raw)
	if err == nil {
		var extra json.RawMessage
		if e := reader.Decode(&extra); e != io.EOF {
			if e == nil {
				err = errors.New("несколько JSON-значений")
			} else {
				err = e
			}
		}
	}
	if err == nil && (len(raw) == 0 || raw[0] != '{') {
		err = errors.New("ожидается объект JSON")
	}
	if err == nil {
		dec := json.NewDecoder(bytes.NewReader(raw))
		dec.DisallowUnknownFields()
		err = dec.Decode(dst)
	}
	if err != nil {
		var tooBig *http.MaxBytesError
		if errors.As(err, &tooBig) {
			writeError(w, http.StatusRequestEntityTooLarge, "Слишком большой запрос")
		} else {
			writeError(w, http.StatusBadRequest, "Некорректный JSON в запросе")
		}
		return false
	}
	return true
}
