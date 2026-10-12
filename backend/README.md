# HelpDesk — сервер (Go + PostgreSQL)

## Запуск

```bash
docker compose up -d          # из корня проекта: PostgreSQL 18 на localhost:5433
cd backend
go run ./cmd/server           # http://localhost:8080, миграции применяются при старте
```

Проверка: `curl localhost:8080/api/health` → `{"db":"ok","status":"ok"}`.

Настройки (переменные окружения, значения по умолчанию подходят для docker-compose):

| Переменная | По умолчанию |
|---|---|
| `DATABASE_URL` | `postgres://helpdesk:helpdesk@localhost:5433/helpdesk?sslmode=disable` |
| `HTTP_ADDR` | `localhost:8080` |

## Тесты

Тесты с базой используют отдельную БД `helpdesk_test` (её схема откатывается и создаётся заново),
поэтому пакеты запускаются по очереди (`-p 1`):

```bash
docker compose exec db createdb -U helpdesk helpdesk_test   # один раз
TEST_DATABASE_URL='postgres://helpdesk:helpdesk@localhost:5433/helpdesk_test?sslmode=disable' \
  go test -p 1 ./...
```

Без `TEST_DATABASE_URL` тесты с базой пропускаются.

## База данных

```bash
docker compose exec db psql -U helpdesk        # консоль psql
```

Схема — `migrations/00001_init.sql` (goose), описание — `docs/design.md`, раздел 6.
Новая миграция — следующий номер: `00002_<что_меняет>.sql` с разделами `-- +goose Up` / `-- +goose Down`.

## Структура

```
cmd/server/        точка входа: настройки → БД → миграции → HTTP
internal/config/   переменные окружения
internal/db/       подключение к PostgreSQL, миграции
internal/httpapi/  маршруты, JSON-ответы, лог запросов
internal/tickets/  заявки и категории
migrations/        SQL-миграции (встраиваются в бинарник)
```
