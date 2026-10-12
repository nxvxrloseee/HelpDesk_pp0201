-- Схема БД HelpDesk (docs/design.md, раздел 6).

-- +goose Up
CREATE TYPE user_role       AS ENUM ('user', 'admin');
CREATE TYPE ticket_priority AS ENUM ('low', 'medium', 'high', 'critical');
CREATE TYPE ticket_status   AS ENUM ('new', 'accepted', 'in_progress', 'waiting', 'done', 'closed');

CREATE TABLE users (
    id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    email         TEXT NOT NULL,
    full_name     TEXT NOT NULL CHECK (length(full_name) BETWEEN 2 AND 100),
    phone         TEXT,
    password_hash TEXT NOT NULL,
    role          user_role NOT NULL DEFAULT 'user',
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- Email уникален без учёта регистра: Ivan@mail.ru и ivan@mail.ru — один адрес.
CREATE UNIQUE INDEX users_email_key ON users (lower(email));

CREATE TABLE categories (
    id         SMALLINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name       TEXT NOT NULL UNIQUE,
    sort_order SMALLINT NOT NULL DEFAULT 0
);

CREATE TABLE tickets (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY, -- номер заявки
    user_id     BIGINT   NOT NULL REFERENCES users (id)      ON DELETE RESTRICT,
    category_id SMALLINT NOT NULL REFERENCES categories (id) ON DELETE RESTRICT,
    title       TEXT NOT NULL CHECK (length(title) BETWEEN 3 AND 200),
    description TEXT NOT NULL CHECK (length(description) BETWEEN 1 AND 10000),
    priority    ticket_priority NOT NULL DEFAULT 'medium',
    status      ticket_status   NOT NULL DEFAULT 'new',
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    closed_at   TIMESTAMPTZ,
    -- дата закрытия есть ровно у закрытых заявок
    CHECK ((status = 'closed') = (closed_at IS NOT NULL))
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
    token_hash BYTEA PRIMARY KEY, -- SHA-256 от токена из cookie
    user_id    BIGINT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    expires_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX sessions_user_idx ON sessions (user_id);

INSERT INTO categories (name, sort_order) VALUES
    ('Техническая проблема', 1),
    ('Проблема с аккаунтом', 2),
    ('Ошибка программы', 3),
    ('Консультация', 4),
    ('Другое', 5);

-- +goose Down
DROP TABLE sessions;
DROP TABLE comments;
DROP TABLE tickets;
DROP TABLE categories;
DROP TABLE users;
DROP TYPE ticket_status;
DROP TYPE ticket_priority;
DROP TYPE user_role;
