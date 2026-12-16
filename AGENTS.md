# AGENTS.md — «Омскодоку: Пасьянс» (Модуль Д, Команда № 13)

Единое руководство для команды из 5 разработчиков и ИИ-агентов по структуре репозитория, зонам ответственности и правилам совместной работы без merge-конфликтов.

## Стек и база данных
- **Backend:** Python 3.11+, FastAPI, SQLAlchemy, Pydantic, `python-docx`, `pandas`, `passlib[bcrypt]`, `pyjwt`.
- **БД:** SQLite `data/omskodoku.db`.
- **Frontend:** Vite, React, TypeScript (проксирование `/api` → `http://localhost:8000`).
- **Исходные данные:**
  - `data/Приложение 1.docx` — план мероприятий Омской области по популяризации ИТ на 2027/2028 гг.
  - `data/Приложение 2.csv` — реестр аккредитованных ИТ-компаний (разделитель `;`, кодировка `cp1251`).

## Зоны ответственности (границы модулей)

Чтобы исключить merge-конфликты, каждый участник работает строго в своей директории:

| Разработчик | Директории / Файлы | Задачи |
| :--- | :--- | :--- |
| **Лид** | `backend/app/main.py`, `docker-compose.yml`, `run.bat`, `run.sh`, `AGENTS.md`, `API_CONTRACT.md` | Каркас FastAPI + CORS, подключение роутеров и вызов сидеров при старте, Docker, скрипты запуска. |
| **Абрамов** | `backend/app/models/`<br>`backend/app/parsers/` | SQLAlchemy-модели (`data/omskodoku.db`), парсеры `Приложение 1.docx` и `Приложение 2.csv`, сидер `seed_sudoku.py` (2 сетки 3×3, 18 карточек). |
| **Янчугов Сергей** | `backend/app/auth/`<br>`backend/app/events/`<br>`backend/app/sudoku/` | JWT-авторизация и роли (`guest`, `partner`, `moderator`, `admin`), управление мероприятиями и модерация, игровой движок судоку 3×3. |
| **Конторин** | `backend/app/rating/` | Рейтинг ТОП-10 ИТ-компаний Омского региона, настройка весов `w1..w5`, синхронизация CSV, расчёт `user_stats` (`/api/sudoku/stats`). |
| **Чернобривенко** | `frontend/` | SPA на React + TypeScript: шапка/вход, Календарь мероприятий, ТОП-10 ИТ-компаний, Пасьянс дня 3×3, Админ-панель. |

> **Правило:** Не изменяйте файлы в чужих папках без согласования. `API_CONTRACT.md` — единый источник правды по таблицам, полям и роутам.

## Правила работы с Git
- `main` — стабильная ветка (для демо и сдачи жюри).
- `dev` — основная ветка интеграции.
- Работа ведётся в feature-ветках от `dev`: `feat/<module>-<task>` (например, `feat/models-parsers`, `feat/auth-events`, `feat/sudoku-engine`, `feat/rating-top10`, `feat/frontend-ui`).
- Быстрый локальный запуск: `run.bat` (Windows), `./run.sh` (Linux/macOS) или `docker compose up --build`.
