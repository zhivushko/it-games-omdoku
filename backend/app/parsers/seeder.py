from typing import Any, Optional

from sqlalchemy.orm import Session

from app.models.database import SessionLocal, init_db
from app.parsers.seed_games import seed_situations, seed_wordle
from app.parsers.seed_sudoku import seed_sudoku


def seed_all(db: Optional[Session] = None) -> dict[str, Any]:
    """Инициализирует БД и сидеры всех игровых режимов «ОмДоку» (5 сеток, 5 Wordle, 5 Ситуаций)."""
    init_db()
    owns_session = db is None
    session = db or SessionLocal()
    try:
        sudoku_result = seed_sudoku(session)
        wordle_result = seed_wordle(session)
        situations_result = seed_situations(session)
        return {
            "sudoku": sudoku_result,
            "wordle": wordle_result,
            "situations": situations_result,
        }
    finally:
        if owns_session:
            session.close()
