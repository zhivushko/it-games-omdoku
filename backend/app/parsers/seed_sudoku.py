import json
from datetime import date, timedelta
from typing import Any

from sqlalchemy.orm import Session

from app.models.models import Card, Grid


GRID_SPECS: list[dict[str, Any]] = [
    {
        "day_offset": 0,
        "row_cats": ["Инструмент", "Понятие", "Профессия"],
        "col_cats": ["Веб-разработка", "Кибербезопасность", "1С"],
        "cards": [
            {
                "title": "React",
                "row_cat": "Инструмент",
                "col_cat": "Веб-разработка",
                "it_domain": "Веб-разработка",
                "explanation": (
                    "React — библиотека для построения интерактивных веб-интерфейсов "
                    "из переиспользуемых компонентов."
                ),
                "source_url": "https://react.dev/learn",
            },
            {
                "title": "Wireshark",
                "row_cat": "Инструмент",
                "col_cat": "Кибербезопасность",
                "it_domain": "Кибербезопасность",
                "explanation": (
                    "Wireshark — анализатор сетевого трафика, позволяющий выявлять "
                    "подозрительные пакеты и аномалии в сети."
                ),
                "source_url": "https://www.wireshark.org/docs/",
            },
            {
                "title": "Конфигуратор 1С",
                "row_cat": "Инструмент",
                "col_cat": "1С",
                "it_domain": "1С",
                "explanation": (
                    "Конфигуратор 1С:Предприятие — среда разработки и настройки "
                    "учётных и управленческих систем на платформе 1С."
                ),
                "source_url": "https://its.1c.ru",
            },
            {
                "title": "REST API",
                "row_cat": "Понятие",
                "col_cat": "Веб-разработка",
                "it_domain": "Веб-разработка",
                "explanation": (
                    "REST API — архитектурный подход к обмену данными между клиентом "
                    "и сервером по протоколу HTTP в формате JSON."
                ),
                "source_url": "https://developer.mozilla.org/ru/docs/Web/HTTP",
            },
            {
                "title": "Многофакторная аутентификация (MFA)",
                "row_cat": "Понятие",
                "col_cat": "Кибербезопасность",
                "it_domain": "Кибербезопасность",
                "explanation": (
                    "MFA требует подтверждения входа несколькими независимыми факторами "
                    "и снижает риск компрометации учётных записей."
                ),
                "source_url": "https://fstec.ru",
            },
            {
                "title": "Регистр сведений 1С",
                "row_cat": "Понятие",
                "col_cat": "1С",
                "it_domain": "1С",
                "explanation": (
                    "Регистр сведений — объект конфигурации 1С для хранения многомерных "
                    "и периодических данных предприятия."
                ),
                "source_url": "https://its.1c.ru",
            },
            {
                "title": "Frontend-разработчик",
                "row_cat": "Профессия",
                "col_cat": "Веб-разработка",
                "it_domain": "Веб-разработка",
                "explanation": (
                    "Frontend-разработчик проектирует адаптивный и доступный веб-интерфейс "
                    "SPA на TypeScript и React."
                ),
                "source_url": "https://omgtu.ru",
            },
            {
                "title": "Специалист по защите информации",
                "row_cat": "Профессия",
                "col_cat": "Кибербезопасность",
                "it_domain": "Кибербезопасность",
                "explanation": (
                    "Инженер ИБ контролирует ролевой доступ, защиту персональных данных "
                    "по 152-ФЗ и расследование инцидентов."
                ),
                "source_url": "https://fstec.ru",
            },
            {
                "title": "Разработчик 1С",
                "row_cat": "Профессия",
                "col_cat": "1С",
                "it_domain": "1С",
                "explanation": (
                    "Разработчик 1С автоматизирует бизнес-процессы, ERP-учёт и "
                    "интеграции в ИТ-компаниях Омской области."
                ),
                "source_url": "https://edu.1c.ru",
            },
        ],
    },
    {
        "day_offset": 1,
        "row_cats": ["ИИ", "Кибербезопасность", "Веб-разработка"],
        "col_cats": ["Python", "SQL", "1С"],
        "cards": [
            {
                "title": "PyTorch",
                "row_cat": "ИИ",
                "col_cat": "Python",
                "it_domain": "ИИ",
                "explanation": (
                    "PyTorch используется для создания и обучения нейронных сетей "
                    "на языке Python."
                ),
                "source_url": "https://pytorch.org/docs/stable/index.html",
            },
            {
                "title": "Векторный поиск (pgvector)",
                "row_cat": "ИИ",
                "col_cat": "SQL",
                "it_domain": "ИИ",
                "explanation": (
                    "Расширение pgvector позволяет хранить векторные представления "
                    "текстов в SQL-БД и выполнять семантический поиск."
                ),
                "source_url": "https://github.com/pgvector/pgvector",
            },
            {
                "title": "Интеллектуальная обработка документов в 1С",
                "row_cat": "ИИ",
                "col_cat": "1С",
                "it_domain": "ИИ",
                "explanation": (
                    "Модели распознавания и классификации документов автоматизируют "
                    "занесение первичных актов и счетов в 1С."
                ),
                "source_url": "https://its.1c.ru",
            },
            {
                "title": "Scapy для аудита сети",
                "row_cat": "Кибербезопасность",
                "col_cat": "Python",
                "it_domain": "Кибербезопасность",
                "explanation": (
                    "Библиотека Scapy на Python применяется для формирования пакетов, "
                    "диагностики сети и проверки правил межсетевого экрана."
                ),
                "source_url": "https://scapy.readthedocs.io",
            },
            {
                "title": "Параметризованные SQL-запросы",
                "row_cat": "Кибербезопасность",
                "col_cat": "SQL",
                "it_domain": "Кибербезопасность",
                "explanation": (
                    "Параметризация запросов предотвращает SQL-инъекции и защищает "
                    "данные пользователей в базе."
                ),
                "source_url": "https://owasp.org/www-community/attacks/SQL_Injection",
            },
            {
                "title": "Ограничение доступа к данным (RLS) в 1С",
                "row_cat": "Кибербезопасность",
                "col_cat": "1С",
                "it_domain": "1С",
                "explanation": (
                    "Механизм RLS в 1С разграничивает права пользователей на уровне "
                    "отдельных записей по требованиям 152-ФЗ."
                ),
                "source_url": "https://its.1c.ru",
            },
            {
                "title": "FastAPI",
                "row_cat": "Веб-разработка",
                "col_cat": "Python",
                "it_domain": "Веб-разработка",
                "explanation": (
                    "FastAPI — современный Python-фреймворк для разработки REST API "
                    "с автоматической OpenAPI-документацией и валидацией Pydantic."
                ),
                "source_url": "https://fastapi.tiangolo.com",
            },
            {
                "title": "SQLAlchemy ORM",
                "row_cat": "Веб-разработка",
                "col_cat": "SQL",
                "it_domain": "Веб-разработка",
                "explanation": (
                    "SQLAlchemy связывает модели Python с реляционными таблицами SQL "
                    "и обеспечивает безопасную работу с базой данных."
                ),
                "source_url": "https://docs.sqlalchemy.org",
            },
            {
                "title": "HTTP-сервисы 1С",
                "row_cat": "Веб-разработка",
                "col_cat": "1С",
                "it_domain": "1С",
                "explanation": (
                    "HTTP-сервисы 1С позволяют публиковать REST/JSON-интерфейсы "
                    "для интеграции учётной базы с веб-приложениями."
                ),
                "source_url": "https://its.1c.ru",
            },
        ],
    },
]


def verify_grid_solvable(
    row_cats: list[str],
    col_cats: list[str],
    cards: list[dict[str, Any]],
) -> bool:
    """
    Deterministic check that a 3x3 grid has a complete valid placement
    of all 9 cards into distinct (row, col) cells matching (row_cat, col_cat).
    """
    if len(row_cats) != 3 or len(col_cats) != 3 or len(cards) != 9:
        return False

    required_cells = {(r, c) for r in row_cats for c in col_cats}
    if len(required_cells) != 9:
        return False

    card_cells = [(card["row_cat"], card["col_cat"]) for card in cards]
    return set(card_cells) == required_cells and len(card_cells) == 9


def seed_sudoku(db: Session, base_date: date | None = None) -> dict[str, int]:
    """
    Seed 2 solvable 3x3 sudoku grids (18 approved cards across Омск IT domains:
    ИИ, Кибербезопасность, Веб-разработка, 1С) idempotently on startup.
    """
    start_date = base_date or date.today()
    existing_cards_by_key: dict[tuple[str, str, str], Card] = {
        (c.title, c.row_cat, c.col_cat): c for c in db.query(Card).all()
    }
    existing_grid_dates: set[date] = {
        row[0] for row in db.query(Grid.play_date).all()
    }
    total_grids = len(existing_grid_dates)

    cards_created = 0
    grids_created = 0

    for spec in GRID_SPECS:
        row_cats: list[str] = spec["row_cats"]
        col_cats: list[str] = spec["col_cats"]
        card_specs: list[dict[str, Any]] = spec["cards"]

        solvable = verify_grid_solvable(row_cats, col_cats, card_specs)
        if not solvable:
            raise ValueError(f"Seed grid for offset {spec['day_offset']} is not solvable")

        deck_ids: list[int] = []
        for c_spec in card_specs:
            key = (c_spec["title"], c_spec["row_cat"], c_spec["col_cat"])
            card = existing_cards_by_key.get(key)
            if card is None:
                card = Card(
                    title=c_spec["title"],
                    row_cat=c_spec["row_cat"],
                    col_cat=c_spec["col_cat"],
                    it_domain=c_spec["it_domain"],
                    explanation=c_spec["explanation"],
                    source_url=c_spec["source_url"],
                    status="approved",
                )
                db.add(card)
                db.flush()
                existing_cards_by_key[key] = card
                cards_created += 1
            deck_ids.append(card.id)

        play_date = start_date + timedelta(days=int(spec["day_offset"]))
        if play_date not in existing_grid_dates and total_grids < len(GRID_SPECS):
            grid = Grid(
                play_date=play_date,
                row_cats_json=json.dumps(row_cats, ensure_ascii=False),
                col_cats_json=json.dumps(col_cats, ensure_ascii=False),
                deck_json=json.dumps(deck_ids),
                is_solvable=True,
            )
            db.add(grid)
            existing_grid_dates.add(play_date)
            total_grids += 1
            grids_created += 1

    if cards_created or grids_created:
        db.commit()

    return {"cards_created": cards_created, "grids_created": grids_created}
