// Package config читает настройки сервера из переменных окружения.
package config

import "os"

type Config struct {
	DatabaseURL string // строка подключения к PostgreSQL
	HTTPAddr    string // адрес, на котором слушает HTTP-сервер
}

// Значения по умолчанию совпадают с docker-compose.yml, чтобы локально всё работало без настройки.
func Load() Config {
	return Config{
		DatabaseURL: getenv("DATABASE_URL", "postgres://helpdesk:helpdesk@localhost:5433/helpdesk?sslmode=disable"),
		HTTPAddr:    getenv("HTTP_ADDR", "localhost:8080"),
	}
}

func getenv(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}
