package users

import "testing"

func TestValidateEmail(t *testing.T) {
	for email, ok := range map[string]bool{
		"anna@mail.ru":            true,
		"a.b+tag@sub.example.com": true,
		"":                        false,
		"anna":                    false,
		"anna@localhost":          false, // без точки в домене
		"Анна <anna@mail.ru>":     false, // только адрес, без имени
		"anna@@mail.ru":           false,
	} {
		f := Fields{}
		ValidateEmail(f, email)
		if f.Empty() != ok {
			t.Errorf("%q: допустим = %v, ожидалось %v", email, f.Empty(), ok)
		}
	}
}

func TestValidatePassword(t *testing.T) {
	for pwd, ok := range map[string]bool{
		"secret123":              true,
		"пароль2026":             true, // кириллица — тоже буквы
		"short1":                 false,
		"onlyletters":            false,
		"1234567890":             false,
		string(make([]byte, 73)): false, // длиннее предела bcrypt
	} {
		f := Fields{}
		ValidatePassword(f, "password", pwd)
		if f.Empty() != ok {
			t.Errorf("%q: допустим = %v, ожидалось %v (%v)", pwd, f.Empty(), ok, f)
		}
	}
}

func TestValidatePhone(t *testing.T) {
	for phone, ok := range map[string]bool{
		"":                 true, // необязательное поле
		"+7 900 123-45-67": true,
		"8 (900) 1234567":  true,
		"123":              false,
		"звоните вечером":  false,
	} {
		f := Fields{}
		ValidatePhone(f, phone)
		if f.Empty() != ok {
			t.Errorf("%q: допустим = %v, ожидалось %v", phone, f.Empty(), ok)
		}
	}
}
