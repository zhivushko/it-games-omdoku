# API_CONTRACT.md — Единый контракт БД и API «Омскодоку: Пасьянс»

Базовый URL: `http://localhost:8000` (на фронтенде все запросы идут через префикс `/api`).
Авторизация: `Authorization: Bearer <access_token>`. При отсутствии токена пользователь считается `guest`.

---

## 1. Схема БД (`data/omskodoku.db`, SQLite + SQLAlchemy)

> **Точки входа модулей Абрамова:**
> - `app.models`: `Base`, `engine`, `SessionLocal`, `get_db`, `init_db`, ORM-модели (`User`, `Event`, `Company`, `RatingWeights`, `Card`, `Grid`, `GameSession`, `SessionMove`, `UserStats`) и Pydantic-схемы.
> - `app.parsers`: `seed_all()` (инициализация таблиц и идемпотентный запуск всех сидеров), `seed_events_from_docx()`, `sync_companies_from_csv()`, `seed_sudoku()`.

### Дополнительное ТЗ
- `users`:
  - `id` (`INTEGER`, PK, autoincrement)
  - `username` (`VARCHAR(100)`, UNIQUE, NOT NULL)
  - `password_hash` (`VARCHAR(255)`, NOT NULL)
  - `role` (`VARCHAR(20)`, NOT NULL, default `'guest'`: `guest` | `partner` | `moderator` | `admin`)
  - `full_name` (`VARCHAR(255)`, NOT NULL, default `''`)
- `events`:
  - `id` (`INTEGER`, PK, autoincrement)
  - `title` (`VARCHAR(500)`, NOT NULL)
  - `date_start` (`DATE`, nullable)
  - `date_end` (`DATE`, nullable)
  - `month_label` (`VARCHAR(100)`, NOT NULL, default `''`)
  - `target_audience` (`VARCHAR(500)`, NOT NULL, default `''`)
  - `description` (`TEXT`, NOT NULL, default `''`)
  - `organizer` (`VARCHAR(500)`, NOT NULL, default `''`)
  - `status` (`VARCHAR(20)`, NOT NULL, default `'approved'`: `approved` | `pending`)
  - `created_by` (`INTEGER`, FK → `users.id` `ON DELETE SET NULL`, nullable)
- `companies`:
  - `id` (`INTEGER`, PK, autoincrement)
  - `inn` (`VARCHAR(20)`, UNIQUE, NOT NULL)
  - `name` (`VARCHAR(500)`, NOT NULL)
  - `region` (`VARCHAR(150)`, NOT NULL, default `'Омская область'`)
  - `accreditation_status` (`VARCHAR(50)`, NOT NULL, default `'Действует'`)
  - `rating_score` (`FLOAT`, NOT NULL, default `0.0`)
- `rating_weights`:
  - `id` (`INTEGER`, PK, autoincrement; базовая запись `id=1`)
  - `w_total_events` (`FLOAT`, NOT NULL, default `0.2`)
  - `w_last_year_events` (`FLOAT`, NOT NULL, default `0.25`)
  - `w_total_days` (`FLOAT`, NOT NULL, default `0.15`)
  - `w_last_year_days` (`FLOAT`, NOT NULL, default `0.2`)
  - `w_unique_audiences` (`FLOAT`, NOT NULL, default `0.2`)

### Базовый проект «Омскодоку: Пасьянс» (судоку 3×3)
- `cards`:
  - `id` (`INTEGER`, PK, autoincrement)
  - `title` (`VARCHAR(255)`, NOT NULL)
  - `row_cat` (`VARCHAR(120)`, NOT NULL)
  - `col_cat` (`VARCHAR(120)`, NOT NULL)
  - `it_domain` (`VARCHAR(120)`, NOT NULL; направления Омска: `ИИ`, `Кибербезопасность`, `Веб-разработка`, `1С`)
  - `explanation` (`TEXT`, NOT NULL, default `''`)
  - `source_url` (`VARCHAR(500)`, NOT NULL, default `''`)
  - `status` (`VARCHAR(30)`, NOT NULL, default `'approved'`: `draft` | `review` | `approved` | `archived`)
- `grids`:
  - `id` (`INTEGER`, PK, autoincrement)
  - `play_date` (`DATE`, UNIQUE, NOT NULL)
  - `row_cats_json` (`TEXT`, NOT NULL; JSON-массив из 3 строк категорий)
  - `col_cats_json` (`TEXT`, NOT NULL; JSON-массив из 3 строк категорий)
  - `deck_json` (`TEXT`, NOT NULL; JSON-массив из 9 `cards.id`)
  - `is_solvable` (`BOOLEAN`, NOT NULL, default `TRUE`)
- `game_sessions`:
  - `id` (`INTEGER`, PK, autoincrement)
  - `user_id` (`INTEGER`, FK → `users.id` `ON DELETE SET NULL`, nullable для гостевого режима)
  - `grid_id` (`INTEGER`, FK → `grids.id` `ON DELETE CASCADE`, NOT NULL)
  - `status` (`VARCHAR(30)`, NOT NULL, default `'in_progress'`: `in_progress` | `won` | `deadlock`)
  - `solve_time_sec` (`INTEGER`, NOT NULL, default `0`)
  - `moves_count` (`INTEGER`, NOT NULL, default `0`)
- `session_moves`:
  - `id` (`INTEGER`, PK, autoincrement)
  - `session_id` (`INTEGER`, FK → `game_sessions.id` `ON DELETE CASCADE`, NOT NULL)
  - `card_id` (`INTEGER`, FK → `cards.id` `ON DELETE CASCADE`, NOT NULL)
  - `cell_row` (`INTEGER`, NOT NULL; `0..2`)
  - `cell_col` (`INTEGER`, NOT NULL; `0..2`)
  - `is_correct` (`BOOLEAN`, NOT NULL)
- `user_stats`:
  - `user_id` (`INTEGER`, PK / FK → `users.id` `ON DELETE CASCADE`)
  - `games_played` (`INTEGER`, NOT NULL, default `0`)
  - `wins_count` (`INTEGER`, NOT NULL, default `0`)
  - `avg_solve_time_sec` (`FLOAT`, NOT NULL, default `0.0`)
  - `best_solve_time_sec` (`INTEGER`, nullable)
  - `intellect_rating` (`INTEGER`, NOT NULL, default `1000`)
  - `current_streak_days` (`INTEGER`, NOT NULL, default `0`)

---

## 2. Система (`backend/app/main.py`)
### `GET /api/health`
- **Response `200`:** `{"status": "ok", "service": "omskodoku-backend"}`

---

## 3. Авторизация и пользователи (`backend/app/auth/`)
Тестовые учётные записи сидера: `admin / admin123`, `moderator / mod123`, `partner / part123`.

### `POST /api/auth/login`
- **Request:** `{"username": "admin", "password": "admin123"}`
- **Response `200`:**
```json
{
  "access_token": "<jwt>",
  "token_type": "bearer",
  "user": {
    "id": 1,
    "username": "admin",
    "full_name": "Администратор",
    "role": "admin"
  }
}
```

### `GET /api/users` *(только `admin`)*
- **Response `200`:** `{"items": [{"id": 1, "username": "admin", "full_name": "...", "role": "admin"}], "total": 1}`

### `POST /api/users` *(только `admin`, самостоятельной регистрации нет)*
- **Request:** `{"username": "partner2", "password": "secret", "full_name": "ООО Тест", "role": "partner"}`
- **Response `201`:** `{"id": 4, "username": "partner2", "full_name": "ООО Тест", "role": "partner"}`

---

## 4. Календарь мероприятий (`backend/app/events/`)
### `GET /api/events` *(доступно `guest` без токена)*
Возвращает только `approved` мероприятия; поддерживает поиск и фильтрацию по аналитическим полям (`search`, `month_label`, `target_audience`, `organizer`, `date_from`, `date_to`).
- **Response `200`:**
```json
{
  "items": [
    {
      "id": 1,
      "title": "Онлайн-урок «Искусственный интеллект в отраслях»",
      "date_start": "2027-09-18",
      "date_end": "2027-10-08",
      "month_label": "Сентябрь 2027 г.",
      "target_audience": "Обучающиеся 1–11 кл.",
      "description": "...",
      "organizer": "Министерство образования",
      "status": "approved",
      "is_recommended": false
    }
  ],
  "total": 1,
  "nearest_event_id": 1
}
```
`is_recommended: true`, если `organizer` входит в ТОП-10 компаний.

### `POST /api/events` и `PUT /api/events/{id}` *(только `moderator`)*
Добавление и редактирование мероприятия.

### `POST /api/events/upload` *(только `partner`)*
Импорт мероприятий из CSV/JSON-шаблона; сохраняет записи со статусом `pending`.
- **Response `200`:** `{"imported_count": 3, "status": "pending"}`

### `GET /api/events/pending` *(только `moderator`)*
Очередь заявок партнёров со статусом `pending`.

### `PATCH /api/events/{id}/approve` *(только `moderator`)*
Переводит заявку из `pending` в `approved`.
- **Response `200`:** `{"id": 10, "status": "approved"}`

---

## 5. Рейтинг ТОП-10 ИТ-компаний Омска и статистика (`backend/app/rating/`)
### `GET /api/companies` *(доступно `guest` без токена)*
Отсортированный по убыванию `rating_score` список аккредитованных ИТ-компаний Омской области. Первые 10 имеют `is_top10: true`.
- **Response `200`:**
```json
{
  "items": [
    {
      "id": 1,
      "inn": "5500000001",
      "name": "ООО «ОмскИТ»",
      "region": "Омская область",
      "accreditation_status": "Действует",
      "rating_score": 92.4,
      "is_top10": true,
      "metrics": {
        "total_events": 12,
        "last_year_events": 6,
        "total_days": 24,
        "last_year_days": 10,
        "unique_audiences": 4
      }
    }
  ],
  "total": 1
}
```

### `POST /api/companies/sync` *(только `admin`)*
Актуализация реестра компаний из `data/Приложение 2.csv`.

### `GET /api/rating/weights` и `PUT /api/rating/weights` *(только `admin`)*
Просмотр и обновление весов `w1..w5` с немедленным пересчётом рейтинга:
```json
{
  "weights": {
    "w_total_events": 0.2,
    "w_last_year_events": 0.25,
    "w_total_days": 0.15,
    "w_last_year_days": 0.2,
    "w_unique_audiences": 0.2
  }
}
```

### `GET /api/sudoku/stats`
Статистика игрока (`user_stats`):
```json
{
  "games_played": 5,
  "wins_count": 4,
  "avg_solve_time_sec": 84.5,
  "best_solve_time_sec": 52,
  "intellect_rating": 1135,
  "current_streak_days": 3
}
```

---

## 6. Игровой движок «Пасьянс дня 3×3» (`backend/app/sudoku/`)
### `GET /api/sudoku/daily`
Возвращает активную сетку 3×3 и колоду из 9 карточек:
```json
{
  "grid_id": 1,
  "play_date": "2026-12-16",
  "row_cats": ["ИИ", "Кибербезопасность", "Веб-разработка"],
  "col_cats": ["Python", "SQL", "1С"],
  "deck": [
    {
      "id": 1,
      "title": "PyTorch",
      "it_domain": "ИИ",
      "source_url": "https://example.org"
    }
  ]
}
```

### `POST /api/sudoku/move`
Проверка хода (свободная ячейка + совпадение `row_cat` и `col_cat` карты):
- **Request:** `{"session_id": 1, "grid_id": 1, "card_id": 1, "cell_row": 0, "cell_col": 0}`
- **Response `200`:**
```json
{
  "is_correct": true,
  "explanation": "PyTorch используется для задач ИИ и пишется на Python.",
  "game_status": "in_progress",
  "it_domain": "ИИ"
}
```
Возможные значения `game_status`: `"in_progress"`, `"won"`, `"deadlock"`.

### `POST /api/sudoku/cards` и `PATCH /api/sudoku/cards/{id}/approve` *(только `moderator`)*
Добавление новой карточки судоку 3×3 и её одобрение.
