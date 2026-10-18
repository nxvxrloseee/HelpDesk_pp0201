package users

import (
	"net/mail"
	"strings"
	"unicode"
	"unicode/utf8"
)

// Fields — ошибки по полям формы: {"email": "Некорректный email"}.
// Ключи совпадают с именами полей в интерфейсе, тексты — с подсказками в формах.
type Fields map[string]string

func (f Fields) Empty() bool { return len(f) == 0 }

// NormalizeEmail убирает пробелы по краям; регистр сохраняем как ввёл пользователь,
// а уникальность проверяет индекс по lower(email).
func NormalizeEmail(s string) string { return strings.TrimSpace(s) }

func ValidateName(f Fields, name string) {
	n := utf8.RuneCountInString(name)
	switch {
	case n < 2:
		f["fullName"] = "Введите имя (минимум 2 символа)"
	case n > 100:
		f["fullName"] = "Имя не длиннее 100 символов"
	}
}

func ValidateEmail(f Fields, email string) {
	addr, err := mail.ParseAddress(email)
	// ParseAddress принимает и «Имя <a@b.c>», поэтому требуем, чтобы результат совпадал с вводом.
	if err != nil || addr.Address != email || len(email) > 254 || !strings.Contains(email[strings.LastIndex(email, "@")+1:], ".") {
		f["email"] = "Некорректный email"
	}
}

// ValidatePassword: 8–72 байта (предел bcrypt), обязательно буквы и цифры.
func ValidatePassword(f Fields, key, password string) {
	if utf8.RuneCountInString(password) < 8 {
		f[key] = "Пароль должен быть не короче 8 символов"
		return
	}
	if len(password) > 72 {
		f[key] = "Пароль слишком длинный (не более 72 байт)"
		return
	}
	var letter, digit bool
	for _, r := range password {
		letter = letter || unicode.IsLetter(r)
		digit = digit || unicode.IsDigit(r)
	}
	if !letter || !digit {
		f[key] = "Пароль должен содержать буквы и цифры"
	}
}

// ValidatePhone: необязательное поле — цифры, пробелы, +, -, скобки; 5–30 символов.
func ValidatePhone(f Fields, phone string) {
	if phone == "" {
		return
	}
	digits := 0
	for _, r := range phone {
		switch {
		case r >= '0' && r <= '9':
			digits++
		case strings.ContainsRune("+-() ", r):
		default:
			f["phone"] = "Телефон может содержать только цифры, пробелы, +, - и скобки"
			return
		}
	}
	if digits < 5 || len(phone) > 30 {
		f["phone"] = "Некорректный номер телефона"
	}
}
