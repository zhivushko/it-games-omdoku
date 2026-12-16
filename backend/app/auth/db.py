import os
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path

from fastapi import HTTPException


def omsk_today():
    return datetime.now(timezone(timedelta(hours=6))).date()


def database_path():
    env_db = os.getenv("OMSKODOKU_DB") or os.getenv("OMSKODOKU_DB_PATH")
    if env_db:
        path = Path(env_db)
        path.parent.mkdir(parents=True, exist_ok=True)
        return str(path)
    env_dir = os.getenv("OMSKODOKU_DATA_DIR")
    if env_dir:
        path = Path(env_dir) / "omskodoku.db"
        path.parent.mkdir(parents=True, exist_ok=True)
        return str(path)
    root = Path(__file__).resolve().parents[2]
    data = root.parent / "data" if root.name == "backend" else root / "data"
    # Compose mounts the source files read-only.
    directory = data if os.access(data, os.W_OK) else root
    return str(directory / "omskodoku.db")


@contextmanager
def database(*, write=False):
    db = sqlite3.connect(database_path(), timeout=10)
    db.row_factory = sqlite3.Row
    try:
        db.execute("PRAGMA foreign_keys=ON")
        with db:
            if write:
                db.execute("BEGIN IMMEDIATE")
            yield db
    finally:
        db.close()


def approve(table, item_id):
    with database(write=True) as db:
        item = db.execute(f"SELECT status FROM {table} WHERE id=?", (item_id,)).fetchone()
        if not item:
            raise HTTPException(404, "Запись не найдена")
        if item["status"] != "pending":
            raise HTTPException(409, "Запись не ожидает модерации")
        db.execute(f"UPDATE {table} SET status='approved' WHERE id=?", (item_id,))
    return {"id": item_id, "status": "approved"}
