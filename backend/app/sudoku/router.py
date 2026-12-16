import json
import random
import secrets
import time
from contextlib import asynccontextmanager
from typing import Annotated, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field

from app.auth.db import database
from app.auth.router import current_user
from .engine import evaluate, load_grid_by_id


@asynccontextmanager
async def lifespan(_: object):
    with database() as db:
        db.executescript(
            """
            CREATE TABLE IF NOT EXISTS cards (
                id INTEGER PRIMARY KEY, title TEXT NOT NULL, row_cat TEXT, col_cat TEXT,
                it_domain TEXT, explanation TEXT, source_url TEXT, status TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS grids (
                id INTEGER PRIMARY KEY, title TEXT NOT NULL DEFAULT 'Сетка 3×3',
                play_date DATE, row_cats_json TEXT, col_cats_json TEXT,
                deck_json TEXT, row_facts_json TEXT NOT NULL DEFAULT '[]',
                col_facts_json TEXT NOT NULL DEFAULT '[]', is_solvable BOOLEAN);
            CREATE TABLE IF NOT EXISTS game_sessions (
                id INTEGER PRIMARY KEY, user_id INTEGER REFERENCES users(id),
                grid_id INTEGER REFERENCES grids(id), status TEXT, solve_time_sec INTEGER,
                moves_count INTEGER NOT NULL DEFAULT 0, started_at INTEGER);
            CREATE TABLE IF NOT EXISTS session_moves (
                id INTEGER PRIMARY KEY, session_id INTEGER REFERENCES game_sessions(id),
                card_id INTEGER REFERENCES cards(id), cell_row INTEGER, cell_col INTEGER,
                is_correct BOOLEAN);
            CREATE INDEX IF NOT EXISTS ix_moves_session ON session_moves(session_id);
            """
        )
        cols = {r["name"] for r in db.execute("PRAGMA table_info(game_sessions)")}
        if "started_at" not in cols:
            db.execute("ALTER TABLE game_sessions ADD COLUMN started_at INTEGER")
    yield


router = APIRouter(prefix="/api/sudoku", tags=["sudoku"], lifespan=lifespan)
Index = Annotated[int, Field(strict=True, ge=0, le=2)]
Identifier = Annotated[int, Field(strict=True, gt=0, le=2**63 - 1)]


class Move(BaseModel):
    session_id: Identifier
    grid_id: Identifier
    card_id: Identifier
    cell_row: Index
    cell_col: Index


@router.get("/grids")
def list_grids():
    """Возвращает список всех 5 вариантов сеток 3×3."""
    with database() as db:
        rows = db.execute("SELECT id, title, row_cats_json, col_cats_json FROM grids WHERE is_solvable=1 ORDER BY id ASC").fetchall()
    return {
        "items": [
            {
                "id": r["id"],
                "title": r["title"] if "title" in r.keys() and r["title"] else f"Сетка #{r['id']}",
                "row_cats": json.loads(r["row_cats_json"]),
                "col_cats": json.loads(r["col_cats_json"]),
            }
            for r in rows
        ],
        "total": len(rows),
    }


def _start_grid_session(user: dict, grid_id: Optional[int] = None, exclude_grid_id: Optional[int] = None):
    with database(write=True) as db:
        grid, rows, cols, row_facts, col_facts, cards = load_grid_by_id(
            db, grid_id=grid_id, exclude_grid_id=exclude_grid_id
        )
        sid = secrets.randbelow(2**53 - 1) + 1
        db.execute(
            """INSERT INTO game_sessions(id, user_id, grid_id, status, solve_time_sec, moves_count, started_at)
               VALUES(?, ?, ?, 'in_progress', 0, 0, ?)""",
            (sid, user["id"], grid["id"], int(time.time())),
        )
    deck = [{k: card[k] for k in ("id", "title", "it_domain", "source_url")} for card in cards.values()]
    random.shuffle(deck)
    return {
        "grid_id": grid["id"],
        "title": grid["title"] if "title" in grid.keys() and grid["title"] else f"Сетка #{grid['id']}",
        "play_date": grid["play_date"],
        "session_id": sid,
        "row_cats": rows,
        "col_cats": cols,
        "row_facts": row_facts,
        "col_facts": col_facts,
        "deck": deck,
    }


@router.get("/grid")
def get_grid(
    grid_id: Optional[int] = Query(default=None, ge=1),
    exclude_grid_id: Optional[int] = Query(default=None, ge=1),
    user=Depends(current_user),
):
    """Загружает выбранную или следующую случайную сетку 3×3."""
    return _start_grid_session(user, grid_id=grid_id, exclude_grid_id=exclude_grid_id)


@router.get("/daily")
def get_daily_grid(
    grid_id: Optional[int] = Query(default=None, ge=1),
    exclude_grid_id: Optional[int] = Query(default=None, ge=1),
    user=Depends(current_user),
):
    """Совместимый эндпоинт старта новой сетки 3×3."""
    return _start_grid_session(user, grid_id=grid_id, exclude_grid_id=exclude_grid_id)


@router.post("/move")
def make_move(body: Move, user=Depends(current_user)):
    with database(write=True) as db:
        session = db.execute(
            "SELECT * FROM game_sessions WHERE id=? AND user_id IS ?",
            (body.session_id, user["id"]),
        ).fetchone()
        if not session:
            raise HTTPException(404, "Партия не найдена")
        if session["status"] != "in_progress":
            raise HTTPException(409, "Партия завершена")
        if session["grid_id"] != body.grid_id:
            raise HTTPException(409, "Сетка не соответствует активной партии")
        _grid, rows, cols, row_facts, col_facts, cards = load_grid_by_id(db, grid_id=body.grid_id)
        return evaluate(db, body, rows, cols, row_facts, col_facts, cards)


@router.get("/stats")
def sudoku_stats(user=Depends(current_user)):
    """Персональная статистика аккаунта для режима «Сетка 3×3»."""
    user_id = user["id"] if isinstance(user, dict) else user.id
    if user_id is None:
        return {
            "games_played": 0,
            "wins_count": 0,
            "win_rate_pct": 0.0,
            "accuracy_pct": 0.0,
            "avg_solve_time_sec": 0.0,
            "best_solve_time_sec": None,
            "intellect_rating": 1000,
            "current_streak_days": 0,
        }
    with database() as db:
        rows = db.execute(
            "SELECT id, status, solve_time_sec FROM game_sessions WHERE user_id = ?",
            (user_id,),
        ).fetchall()
        move_row = db.execute(
            """SELECT COUNT(*) AS total_moves,
                      COALESCE(SUM(CASE WHEN is_correct=1 THEN 1 ELSE 0 END), 0) AS correct_moves
               FROM session_moves sm
               JOIN game_sessions gs ON gs.id = sm.session_id
               WHERE gs.user_id = ?""",
            (user_id,),
        ).fetchone()
    played = len(rows)
    wins = [r["solve_time_sec"] for r in rows if r["status"] == "won"]
    wins_count = len(wins)
    times = [t for t in wins if t is not None and t > 0]
    avg_time = round(sum(times) / len(times), 2) if times else 0.0
    best_time = min(times, default=None)
    total_moves = int(move_row["total_moves"] or 0) if move_row else 0
    correct_moves = int(move_row["correct_moves"] or 0) if move_row else 0
    accuracy_pct = round((correct_moves / total_moves) * 100, 1) if total_moves > 0 else 0.0
    win_rate_pct = round((wins_count / played) * 100, 1) if played > 0 else 0.0
    speed_bonus = sum(max(0, 15 - (t // 15)) for t in times)
    return {
        "games_played": played,
        "wins_count": wins_count,
        "win_rate_pct": win_rate_pct,
        "accuracy_pct": accuracy_pct,
        "avg_solve_time_sec": avg_time,
        "best_solve_time_sec": best_time,
        "intellect_rating": 1000 + 25 * wins_count + speed_bonus,
        "current_streak_days": 1 if wins_count > 0 else 0,
    }
