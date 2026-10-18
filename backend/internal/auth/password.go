// Package auth — хранение паролей и сессии входа.
package auth

import "golang.org/x/crypto/bcrypt"

// Стоимость bcrypt: 2^12 раундов — около 0,2–0,3 с на хеш. Медленно для подбора, терпимо для входа.
const bcryptCost = 12

func HashPassword(password string) (string, error) {
	h, err := bcrypt.GenerateFromPassword([]byte(password), bcryptCost)
	if err != nil {
		return "", err
	}
	return string(h), nil
}

// CheckPassword сравнивает пароль с хешем за постоянное время (это делает сам bcrypt).
func CheckPassword(hash, password string) bool {
	return bcrypt.CompareHashAndPassword([]byte(hash), []byte(password)) == nil
}

// dummyHash используется, когда пользователь с таким email не найден: bcrypt всё равно выполняется,
// и по времени ответа нельзя понять, зарегистрирован ли адрес.
var dummyHash = func() string {
	h, err := HashPassword("timing-equalizer-password")
	if err != nil {
		panic(err)
	}
	return h
}()

// CheckPasswordOrDummy проверяет пароль, а при пустом хеше тратит то же время впустую и возвращает false.
func CheckPasswordOrDummy(hash, password string) bool {
	if hash == "" {
		CheckPassword(dummyHash, password)
		return false
	}
	return CheckPassword(hash, password)
}
