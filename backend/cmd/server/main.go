// Точка входа HelpDesk API: настройки → подключение к БД → миграции → HTTP-сервер.
package main

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"helpdesk/internal/auth"
	"helpdesk/internal/config"
	"helpdesk/internal/db"
	"helpdesk/internal/httpapi"
	"helpdesk/internal/tickets"
	"helpdesk/internal/users"
)

func main() {
	if err := run(); err != nil {
		slog.Error("сервер остановлен с ошибкой", "err", err)
		os.Exit(1)
	}
}

func run() error {
	cfg := config.Load()

	// ctx отменяется по Ctrl+C или SIGTERM — так сервер завершается аккуратно.
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	pool, err := db.Connect(ctx, cfg.DatabaseURL)
	if err != nil {
		return err
	}
	defer pool.Close()

	version, err := db.Migrate(ctx, pool)
	if err != nil {
		return err
	}
	slog.Info("база данных готова", "schema_version", version)

	if err := seed(ctx, cfg, pool); err != nil {
		return err
	}

	srv := &http.Server{
		Addr:              cfg.HTTPAddr,
		Handler:           httpapi.New(pool, httpapi.Options{CookieSecure: cfg.CookieSecure}),
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       15 * time.Second,
		WriteTimeout:      15 * time.Second,
		IdleTimeout:       60 * time.Second,
	}

	errCh := make(chan error, 1)
	go func() {
		slog.Info("сервер запущен", "addr", "http://"+cfg.HTTPAddr)
		errCh <- srv.ListenAndServe()
	}()

	select {
	case err := <-errCh:
		if !errors.Is(err, http.ErrServerClosed) {
			return err
		}
	case <-ctx.Done():
		slog.Info("остановка сервера…")
		shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()
		if err := srv.Shutdown(shutdownCtx); err != nil {
			return err
		}
	}
	return nil
}

// seed создаёт администратора и (для разработки) демонстрационных пользователей.
func seed(ctx context.Context, cfg config.Config, pool *pgxpool.Pool) error {
	created, err := users.EnsureAdmin(ctx, pool, auth.HashPassword, cfg.AdminEmail, cfg.AdminPassword, cfg.AdminName)
	if err != nil {
		return err
	}
	if created {
		slog.Info("создан администратор", "email", cfg.AdminEmail)
		if cfg.AdminPassword == config.DevPassword {
			slog.Warn("у администратора пароль по умолчанию — для реального сервера задайте ADMIN_PASSWORD")
		}
	}
	if cfg.SeedDemo {
		n, err := users.SeedDemo(ctx, pool, auth.HashPassword, config.DevPassword)
		if err != nil {
			return err
		}
		if n > 0 {
			slog.Info("созданы демонстрационные пользователи", "count", n)
		}
		if n, err = tickets.SeedDemo(ctx, pool); err != nil {
			return err
		}
		if n > 0 {
			slog.Info("созданы демонстрационные заявки", "count", n)
		}
	}
	return nil
}
