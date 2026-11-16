# HelpDesk — сервер (Go + PostgreSQL)

## Запуск

```bash
docker compose up -d          # из корня проекта: PostgreSQL 18 на localhost:5434
cd backend
go run ./cmd/server           # http://localhost:8080, миграции применяются при старте
```

Проверка: `curl localhost:8080/api/health` → `{"db":"ok","status":"ok"}`.

Настройки (переменные окружения, значения по умолчанию подходят для docker-compose):

| Переменная | По умолчанию |
|---|---|
| `DATABASE_URL` | `postgres://helpdesk:helpdesk@localhost:5434/helpdesk?sslmode=disable` |
| `HTTP_ADDR` | `localhost:8080` |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` / `ADMIN_NAME` | `admin@helpdesk.local` / `password123` / `Сергей Админов` — администратор создаётся при первом запуске |
| `SEED_DEMO` | `1` — создать демо-пользователей (`user@`, `ivanov@`, `smirnova@`, `kozlov@helpdesk.local`, пароль `password123`) и 18 демо-заявок (только если таблица заявок пуста) |
| `COOKIE_SECURE` | `0` — поставить `1`, когда сервер работает за HTTPS |

Значения по умолчанию — только для разработки. На реальном сервере: свой `ADMIN_PASSWORD`, `SEED_DEMO=0`, `COOKIE_SECURE=1`.

## API

| Запрос | Доступ | Что делает |
|---|---|---|
| `GET /api/health` | все | сервер и БД работают |
| `POST /api/auth/register` | все | регистрация (роль всегда `user`), сразу выполняет вход |
| `POST /api/auth/login` | все | вход, ставит cookie `helpdesk_session` (HttpOnly, SameSite=Lax, 7 дней) |
| `POST /api/auth/logout` | все | выход: удаляет сессию в БД и cookie |
| `GET /api/me` | вошедший | текущий пользователь (401, если не вошёл) |
| `PATCH /api/me` | вошедший | изменить имя, email, телефон |
| `PUT /api/me/password` | вошедший | сменить пароль; остальные сессии пользователя завершаются |
| `GET /api/categories` | вошедший | категории заявок |
| `GET /api/tickets` | вошедший | заявки с именем автора, новые сверху: пользователю — свои, администратору — все |
| `POST /api/tickets` | пользователь | создать заявку (`title`, `description`, `categoryId`, `priority`); статус `new`, номер и даты ставит БД |
| `GET /api/tickets/{id}` | автор или администратор | `{ticket, author}`; чужая заявка — 404 |
| `PATCH /api/tickets/{id}` | администратор | изменить `status` и/или `priority`; закрытие = статус `closed` (дату закрытия ставит БД, при возврате в работу она стирается) |
| `GET /api/admin/users/{id}` | администратор | данные пользователя и число его заявок |

Ошибки: `{"error": "текст", "fields": {"поле": "текст"}}`; коды 400, 401, 403, 404, 415 (не JSON), 422 (ошибки полей).
Запросы с телом принимаются только как `Content-Type: application/json` — вместе с SameSite-cookie это защита от CSRF.

## Тесты

Тесты с базой используют отдельную БД `helpdesk_test` (её схема откатывается и создаётся заново),
поэтому пакеты запускаются по очереди (`-p 1`):

```bash
docker compose exec db createdb -U helpdesk helpdesk_test   # один раз
TEST_DATABASE_URL='postgres://helpdesk:helpdesk@localhost:5434/helpdesk_test?sslmode=disable' \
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
internal/auth/     bcrypt, сессии, cookie
internal/users/    пользователи: хранение, проверка данных, начальное заполнение
internal/httpapi/  маршруты, проверка прав, JSON-ответы, лог запросов
internal/tickets/  заявки, категории, демо-заявки
migrations/        SQL-миграции (встраиваются в бинарник)
```

## Переписка (неделя 7)

GET /api/tickets/{id}/comments возвращает историю с автором, ролью и временем в порядке created_at, id.
POST по тому же адресу принимает JSON с полем body (1–5000 символов), возвращает 201 и сообщение.
Доступ имеют автор заявки и администратор; чужая заявка возвращает 404. Закрытая заявка доступна для чтения, отправка возвращает 409.
Вставка сообщения и обновление даты заявки выполняются в одной транзакции с блокировкой строки заявки.
Старая тестовая переписка из localStorage не импортируется: история теперь хранится в PostgreSQL.

## Поиск и фильтры (неделя 8)

GET /api/tickets поддерживает q (часть названия без учёта регистра или номер, например #19), status, category (положительный идентификатор), priority, sort (created_desc или created_asc).
Условия объединяются через AND и всегда ограничены правами текущей роли. Спецсимволы % и _ ищутся буквально. Некорректные фильтры возвращают 422.
Сортировка стабильная: created_at, id в выбранном направлении. Постраничный вывод в этом инкременте не добавлен.

## Статистика (неделя 9)

GET /api/admin/stats доступен только администратору. Возвращает total, new, inProgress, done, closed, high, critical.
Все значения считаются одним запросом count(*) FILTER по tickets. High и critical учитывают заявки всех статусов.
Пустая таблица даёт нули; ответ запрещено кешировать (Cache-Control: no-store).
