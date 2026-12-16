from typing import Any, Optional

from sqlalchemy.orm import Session

from app.models.database import SessionLocal, init_db
from app.parsers.seed_sudoku import seed_sudoku


def seed_all(db: Optional[Session] = None) -> dict[str, Any]:
    """Инициализирует таблицы БД и запускает сидер сеток и карточек судоку 3×3."""
    init_db()
    owns_session = db is None
    session = db or SessionLocal()
    try:
        sudoku_result = seed_sudoku(session)
        return {"sudoku": sudoku_result}
    finally:
        if owns_session:
            session.close()
