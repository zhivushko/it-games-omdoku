from typing import Any, Optional

from sqlalchemy.orm import Session

from app.models.database import SessionLocal, init_db
from app.parsers.companies_csv import ensure_default_rating_weights, sync_companies_from_csv
from app.parsers.events_docx import seed_events_from_docx
from app.parsers.seed_sudoku import seed_sudoku


def seed_all(db: Optional[Session] = None) -> dict[str, Any]:
    """
    Initialize database tables and run all startup seeders idempotently:
    - default rating_weights
    - events from Приложение 1.docx
    - Omsk active IT companies from Приложение 2.csv
    - 2 solvable 3x3 sudoku grids and 18 approved cards
    """
    init_db()
    owns_session = db is None
    session = db or SessionLocal()
    try:
        ensure_default_rating_weights(session)
        events_inserted = seed_events_from_docx(session)
        companies_result = sync_companies_from_csv(session)
        sudoku_result = seed_sudoku(session)
        return {
            "events_inserted": events_inserted,
            "companies": companies_result,
            "sudoku": sudoku_result,
        }
    finally:
        if owns_session:
            session.close()
