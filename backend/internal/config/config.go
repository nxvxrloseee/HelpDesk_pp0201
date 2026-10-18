// Package config читает настройки сервера из переменных окружения.
package config

import "os"

type Config struct {
	DatabaseURL string // строка подключения к PostgreSQL
	HTTPAddr    string // адрес, на котором слушает HTTP-сервер

	// Администратор, создаваемый при первом запуске (если пользователя с таким email ещё нет).
	AdminEmail    string
	AdminPassword string
	AdminName     string

	SeedDemo     bool // создать демонстрационных пользователей (для разработки и показа)
	CookieSecure bool // cookie только по HTTPS — включать, когда сервер работает за HTTPS
}

// Значения по умолчанию рассчитаны на локальную разработку с docker-compose.yml.
// На реальном сервере обязательно задать ADMIN_PASSWORD, SEED_DEMO=0 и COOKIE_SECURE=1.
func Load() Config {
	return Config{
		DatabaseURL:   getenv("DATABASE_URL", "postgres://helpdesk:helpdesk@localhost:5434/helpdesk?sslmode=disable"),
		HTTPAddr:      getenv("HTTP_ADDR", "localhost:8080"),
		AdminEmail:    getenv("ADMIN_EMAIL", "admin@helpdesk.local"),
		AdminPassword: getenv("ADMIN_PASSWORD", DevPassword),
		AdminName:     getenv("ADMIN_NAME", "Сергей Админов"),
		SeedDemo:      getenv("SEED_DEMO", "1") == "1",
		CookieSecure:  getenv("COOKIE_SECURE", "0") == "1",
	}
}

// DevPassword — пароль администратора и демо-пользователей по умолчанию (только для разработки).
const DevPassword = "password123"

func getenv(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}
