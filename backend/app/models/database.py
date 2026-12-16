import os
from pathlib import Path
from typing import Generator

from sqlalchemy import create_engine, event
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker


def get_data_dir() -> Path:
    """Resolve the shared data directory across local runs and Docker."""
    env_dir = os.getenv("OMSKODOKU_DATA_DIR")
    if env_dir:
        path = Path(env_dir)
        path.mkdir(parents=True, exist_ok=True)
        return path

    here = Path(__file__).resolve()
    candidates: list[Path] = []
    if len(here.parents) > 2:
        candidates.append(here.parents[2] / "data")  # /app/data in Docker
    if len(here.parents) > 3:
        candidates.append(here.parents[3] / "data")  # <repo>/data locally
    candidates.extend([Path.cwd() / "data", Path.cwd().parent / "data"])

    for candidate in candidates:
        if candidate.is_dir() and (
            (candidate / "Приложение 1.docx").exists()
            or (candidate / "Приложение 2.csv").exists()
        ):
            return candidate

    for candidate in candidates:
        if candidate.is_dir():
            return candidate

    fallback = here.parents[3] / "data" if len(here.parents) > 3 else here.parents[2] / "data"
    fallback.mkdir(parents=True, exist_ok=True)
    return fallback


def get_db_path() -> Path:
    """Return path to SQLite database file data/omskodoku.db."""
    env_db = os.getenv("OMSKODOKU_DB_PATH")
    if env_db:
        path = Path(env_db)
        path.parent.mkdir(parents=True, exist_ok=True)
        return path
    data_dir = get_data_dir()
    data_dir.mkdir(parents=True, exist_ok=True)
    return data_dir / "omskodoku.db"


def get_database_url() -> str:
    """Return SQLAlchemy database URL."""
    env_url = os.getenv("DATABASE_URL")
    if env_url:
        return env_url
    return f"sqlite:///{get_db_path().as_posix()}"


DATABASE_URL = get_database_url()

connect_args = {"check_same_thread": False} if DATABASE_URL.startswith("sqlite") else {}
engine = create_engine(DATABASE_URL, connect_args=connect_args)

if DATABASE_URL.startswith("sqlite"):

    @event.listens_for(engine, "connect")
    def _set_sqlite_pragma(dbapi_connection, _connection_record) -> None:
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()


SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


class Base(DeclarativeBase):
    """Base declarative class for all SQLAlchemy models."""


def init_db() -> None:
    """Create all database tables if they do not exist."""
    from app.models import models  # noqa: F401

    Base.metadata.create_all(bind=engine)


def get_db() -> Generator[Session, None, None]:
    """FastAPI dependency yielding a SQLAlchemy session."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
