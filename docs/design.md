# HelpDesk — проектирование системы (неделя 1)

Веб-приложение для создания и обработки заявок пользователей. Пользователь описывает проблему и отслеживает статус обращения, администратор принимает заявки в работу, общается с автором и закрывает их.

## 1. Технологии

| Часть | Технология |
|---|---|
| Сервер (API) | Go, стандартный `net/http`, обмен данными в JSON |
| База данных | PostgreSQL, драйвер `pgx`, миграции `goose` |
| Интерфейс | SPA на React + TypeScript (сборка Vite) |
| Пароли | хеширование bcrypt |
| Авторизация | сессия в cookie (HttpOnly), сессии хранятся в БД |

Интерфейс и сервер общаются только через REST API (`/api/...`). В режиме разработки Vite проксирует `/api` на Go-сервер, поэтому браузер видит один адрес и CORS не нужен.

## 2. Роли

| Роль | Кто это | Как появляется |
|---|---|---|
| Гость | не вошёл в систему | — |
| Пользователь (`user`) | сотрудник/клиент, у которого возникла проблема | самостоятельная регистрация |
| Администратор (`admin`) | специалист поддержки | создаётся при первом запуске сервера из настроек (email/пароль в переменных окружения); через регистрацию стать администратором нельзя |

## 3. Функции системы

### Гость
- регистрация (имя, email, пароль);
- вход по email и паролю.

### Пользователь
- выход из аккаунта;
- просмотр и редактирование профиля (имя, email, телефон, смена пароля);
- создание заявки: название, описание, категория, приоритет; дата создания и номер проставляются автоматически, статус — «Новая»;
- список своих заявок с текущим статусом;
- просмотр своей заявки и переписки по ней;
- добавление комментариев к своей заявке (кроме закрытой).

### Администратор
- все заявки всех пользователей;
- открытие любой заявки, просмотр данных автора;
- изменение статуса и приоритета;
- ответы и комментарии в заявке;
- закрытие выполненных заявок;
- поиск по названию и номеру, фильтры по статусу, категории, приоритету, сортировка по дате создания;
- статистика: всего, новые, в работе, выполненные, закрытые, высокий и критический приоритет.

### Матрица прав

| Действие | Гость | Пользователь | Админ |
|---|:-:|:-:|:-:|
| Регистрация, вход | ✔ | — | — |
| Профиль: просмотр/редактирование своего | — | ✔ | ✔ |
| Создать заявку | — | ✔ | — |
| Видеть заявку | — | только свои | все |
| Комментировать | — | свои, не закрытые | любые, не закрытые |
| Менять статус / приоритет | — | — | ✔ |
| Закрыть заявку | — | — | ✔ (из статуса «Выполнена») |
| Поиск и фильтры | — | по своим заявкам | по всем |
| Статистика, данные пользователей | — | — | ✔ |

Все проверки прав выполняются на сервере; интерфейс только скрывает недоступные кнопки.

## 4. Справочники

**Категории** (отдельная таблица, можно пополнять): техническая проблема, проблема с аккаунтом, ошибка программы, консультация, другое.

**Приоритеты:** низкий (`low`), средний (`medium`), высокий (`high`), критический (`critical`).

**Статусы:**

| Код | Название | Смысл |
|---|---|---|
| `new` | Новая | создана, ещё не рассмотрена |
| `accepted` | Принята | администратор взял заявку |
| `in_progress` | В работе | идёт решение |
| `waiting` | Ожидает ответа | администратор ждёт уточнения от пользователя |
| `done` | Выполнена | проблема решена |
| `closed` | Закрыта | обращение завершено, комментарии запрещены |

Обычный путь заявки:

```mermaid
stateDiagram-v2
    state "Новая" as new
    state "Принята" as accepted
    state "В работе" as in_progress
    state "Ожидает ответа" as waiting
    state "Выполнена" as done
    state "Закрыта" as closed
    [*] --> new
    new --> accepted
    accepted --> in_progress
    in_progress --> waiting
    waiting --> in_progress
    in_progress --> done
    done --> closed
    done --> in_progress : проблема не решена
    closed --> [*]
```

Администратор может выставить любой статус вручную (например, закрыть дубликат), но кнопка «Закрыть» показывается для выполненных заявок.

## 5. Страницы и навигация

| Адрес | Страница | Доступ |
|---|---|---|
| `/login` | Вход | гость |
| `/register` | Регистрация | гость |
| `/` | Главная: для пользователя — сводка по своим заявкам и кнопка «Создать заявку»; администратора перенаправляет в `/admin` | вошедший |
| `/profile` | Профиль: просмотр и редактирование, смена пароля | вошедший |
| `/tickets` | Мои заявки: таблица, поиск, фильтры | пользователь |
| `/tickets/new` | Создание заявки | пользователь |
| `/tickets/:id` | Заявка: данные, статус, переписка, форма комментария | автор или админ |
| `/admin` | Панель администратора: статистика + последние новые заявки | админ |
| `/admin/tickets` | Все заявки: поиск, фильтры, сортировка | админ |
| `/admin/tickets/:id` | Заявка + данные автора + смена статуса/приоритета + закрытие | админ |

Навигация — верхняя панель:

- **гость:** логотип · Вход · Регистрация;
- **пользователь:** логотип · Главная · Мои заявки · Создать заявку · (справа) имя → Профиль / Выйти;
- **администратор:** логотип · Панель · Все заявки · (справа) имя → Профиль / Выйти.

Прямой переход на недоступную страницу: гость → на `/login`, пользователь на `/admin/*` → на `/`.

```mermaid
flowchart LR
    L[Вход] <--> R[Регистрация]
    L -->|user| H[Главная]
    L -->|admin| A[Панель админа]
    H --> T[Мои заявки] --> TV[Заявка]
    H --> N[Создать заявку] --> TV
    A --> AT[Все заявки] --> ATV[Заявка: управление]
    H & A --> P[Профиль]
```

## 6. База данных

### ER-диаграмма

```mermaid
erDiagram
    USERS ||--o{ TICKETS : "создаёт"
    USERS ||--o{ COMMENTS : "пишет"
    USERS ||--o{ SESSIONS : "входит"
    CATEGORIES ||--o{ TICKETS : "классифицирует"
    TICKETS ||--o{ COMMENTS : "содержит"

    USERS {
        bigint id PK
        text email UK
        text full_name
        text phone
        text password_hash
        user_role role
        timestamptz created_at
        timestamptz updated_at
    }
    CATEGORIES {
        smallint id PK
        text name UK
        smallint sort_order
    }
    TICKETS {
        bigint id PK "номер заявки"
        bigint user_id FK
        smallint category_id FK
        text title
        text description
        ticket_priority priority
        ticket_status status
        timestamptz created_at
        timestamptz updated_at
        timestamptz closed_at
    }
    COMMENTS {
        bigint id PK
        bigint ticket_id FK
        bigint author_id FK
        text body
        timestamptz created_at
    }
    SESSIONS {
        bytea token_hash PK
        bigint user_id FK
        timestamptz created_at
        timestamptz expires_at
    }
```

### Связи

| Связь | Тип | Удаление |
|---|---|---|
| users → tickets | один ко многим (автор заявки) | запрещено удалять пользователя с заявками (`RESTRICT`) |
| categories → tickets | один ко многим | запрещено удалять используемую категорию (`RESTRICT`) |
| tickets → comments | один ко многим (история переписки) | комментарии удаляются вместе с заявкой (`CASCADE`) |
| users → comments | один ко многим (автор сообщения) | `RESTRICT` |
| users → sessions | один ко многим (активные входы) | `CASCADE` |

Роль автора комментария (пользователь или администратор) берётся из `users.role` через `author_id`, поэтому отдельное поле не нужно.

### Черновик схемы (SQL)

Окончательная версия — миграция `backend/migrations/00001_init.sql` (неделя 3). По сравнению с черновиком в ней добавлены: проверка длины имени (2–100 символов), правило «дата закрытия есть ровно у закрытых заявок» (`CHECK ((status = 'closed') = (closed_at IS NOT NULL))`) и индекс `sessions (user_id)`.

```sql
CREATE TYPE user_role       AS ENUM ('user', 'admin');
CREATE TYPE ticket_priority AS ENUM ('low', 'medium', 'high', 'critical');
CREATE TYPE ticket_status   AS ENUM ('new', 'accepted', 'in_progress', 'waiting', 'done', 'closed');

CREATE TABLE users (
    id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    email         TEXT NOT NULL,
    full_name     TEXT NOT NULL,
    phone         TEXT,
    password_hash TEXT NOT NULL,
    role          user_role NOT NULL DEFAULT 'user',
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX users_email_key ON users (lower(email));

CREATE TABLE categories (
    id         SMALLINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name       TEXT NOT NULL UNIQUE,
    sort_order SMALLINT NOT NULL DEFAULT 0
);

CREATE TABLE tickets (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id     BIGINT   NOT NULL REFERENCES users (id)      ON DELETE RESTRICT,
    category_id SMALLINT NOT NULL REFERENCES categories (id) ON DELETE RESTRICT,
    title       TEXT NOT NULL CHECK (length(title) BETWEEN 3 AND 200),
    description TEXT NOT NULL CHECK (length(description) BETWEEN 1 AND 10000),
    priority    ticket_priority NOT NULL DEFAULT 'medium',
    status      ticket_status   NOT NULL DEFAULT 'new',
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    closed_at   TIMESTAMPTZ
);
CREATE INDEX tickets_user_created_idx ON tickets (user_id, created_at DESC);
CREATE INDEX tickets_created_idx      ON tickets (created_at DESC);
CREATE INDEX tickets_status_idx       ON tickets (status);

CREATE TABLE comments (
    id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    ticket_id  BIGINT NOT NULL REFERENCES tickets (id) ON DELETE CASCADE,
    author_id  BIGINT NOT NULL REFERENCES users (id)   ON DELETE RESTRICT,
    body       TEXT NOT NULL CHECK (length(body) BETWEEN 1 AND 5000),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX comments_ticket_idx ON comments (ticket_id, created_at);

CREATE TABLE sessions (
    token_hash BYTEA PRIMARY KEY,
    user_id    BIGINT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    expires_at TIMESTAMPTZ NOT NULL
);

INSERT INTO categories (name, sort_order) VALUES
    ('Техническая проблема', 1),
    ('Проблема с аккаунтом', 2),
    ('Ошибка программы', 3),
    ('Консультация', 4),
    ('Другое', 5);
```

Почему так:
- **Номер заявки** — это `tickets.id`; отдельное поле не нужно, поиск по номеру — `WHERE id = $1`.
- **Категории — таблица**, потому что это отдельная сущность по заданию и список может меняться; **приоритет и статус — ENUM**, потому что их набор фиксирован и завязан на логику программы.
- **Email уникален без учёта регистра** (`lower(email)`), чтобы нельзя было зарегистрировать `Ivan@mail.ru` и `ivan@mail.ru`.
- **Пароль** хранится только как bcrypt-хеш.
- **Сессия** хранится как SHA-256 от токена: даже при утечке базы украденные записи нельзя использовать для входа.
- **Статистика** считается запросом `count(*) FILTER (WHERE ...)` по `tickets`, отдельная таблица не нужна.

## 7. REST API (план)

| Метод и путь | Назначение | Доступ |
|---|---|---|
| `POST /api/auth/register` | регистрация | гость |
| `POST /api/auth/login` | вход, выдаёт cookie сессии | гость |
| `POST /api/auth/logout` | выход, удаляет сессию | вошедший |
| `GET /api/me` | текущий пользователь | вошедший |
| `PATCH /api/me` | изменить профиль | вошедший |
| `PUT /api/me/password` | сменить пароль | вошедший |
| `GET /api/categories` | список категорий | вошедший |
| `GET /api/tickets` | заявки: свои (user) или все (admin); параметры `q`, `id`, `status`, `category`, `priority`, `sort=created_asc\|created_desc`, `page` | вошедший |
| `POST /api/tickets` | создать заявку | пользователь |
| `GET /api/tickets/{id}` | заявка (+ автор для админа) | автор или админ |
| `PATCH /api/tickets/{id}` | статус и/или приоритет | админ |
| `GET /api/tickets/{id}/comments` | переписка | автор или админ |
| `POST /api/tickets/{id}/comments` | новый комментарий | автор или админ |
| `GET /api/admin/stats` | статистика | админ |
| `GET /api/admin/users/{id}` | данные пользователя | админ |

Ошибки возвращаются единообразно: `{"error": "текст", "fields": {"email": "уже занят"}}` с кодами 400/401/403/404/409/422.

## 8. Структура проекта

```
PP/
├── docs/                    проектная документация
├── docker-compose.yml       PostgreSQL для разработки
├── backend/                 Go
│   ├── cmd/server/main.go   точка входа: конфиг, БД, миграции, HTTP-сервер
│   ├── migrations/          SQL-миграции (goose)
│   └── internal/
│       ├── config/          настройки из переменных окружения
│       ├── db/              подключение к PostgreSQL
│       ├── auth/            пароли, сессии, middleware ролей
│       ├── users/           профиль
│       ├── tickets/         заявки, поиск, фильтры, статистика
│       ├── comments/        переписка
│       └── httpapi/         маршруты, JSON-ответы, ошибки
└── frontend/                React + TypeScript (Vite)
    └── src/
        ├── api/             запросы к серверу
        ├── pages/           страницы из раздела 5
        ├── components/      шапка, таблица заявок, бейджи статусов
        └── auth/            контекст текущего пользователя, защита маршрутов
```

## 9. План по неделям

| Неделя | Результат |
|---|---|
| 1 (29.09–04.10) | этот документ |
| 2 (05.10–11.10) | страницы интерфейса на React с тестовыми данными |
| 3 (12.10–18.10) | PostgreSQL, миграции, подключение Go-сервера к БД |
| 4 (19.10–25.10) | регистрация, вход, выход, bcrypt, роли |
| 5 (26.10–01.11) | создание и просмотр заявок |
| 6 (02.11–08.11) | панель администратора |
| 7 (09.11–15.11) | комментарии |
| 8 (16.11–22.11) | поиск и фильтры |
| 9 (23.11–29.11) | статистика, единый стиль |
| 10 (30.11–06.12) | тестирование и исправление ошибок |
| финал (07.12–09.12) | проверка, видео-демонстрация |
