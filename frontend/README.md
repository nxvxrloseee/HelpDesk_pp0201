# HelpDesk — интерфейс (React + TypeScript + Vite)

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # проверка типов + сборка в dist/
npm run lint     # oxlint
```

Нужен запущенный Go-сервер (см. `backend/README.md`): Vite перенаправляет запросы `/api` на `localhost:8080`.

## Данные

`src/api/index.ts` повторяет REST API из `docs/design.md`. Категории уже приходят с сервера
из PostgreSQL (неделя 3); остальное пока работает на тестовых данных из `src/api/mockData.ts`
с сохранением в `localStorage` и переводится на сервер начиная с недели 4.

| Аккаунт | Email | Пароль |
|---|---|---|
| Пользователь | `user@helpdesk.local` | `password123` |
| Администратор | `admin@helpdesk.local` | `password123` |

Кнопка «Сбросить тестовые данные» на странице входа возвращает исходное состояние.

## Структура

```
src/
  api/          доступ к данным (сейчас — тестовые данные)
  auth/         текущий пользователь, защита маршрутов по ролям
  components/   шапка, таблица и фильтры заявок, бейджи, поля форм
  pages/        страницы (admin/ — панель администратора)
  types.ts      типы и подписи статусов/приоритетов
```
