import secrets
import time
from contextlib import asynccontextmanager
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from app.auth.db import approve, database
from app.auth.router import Text, current_user, require_role
from .engine import active_grid, evaluate


@asynccontextmanager
async def lifespan(app):
    with database() as db:
        db.executescript("""
            CREATE TABLE IF NOT EXISTS cards (
                id INTEGER PRIMARY KEY, title TEXT NOT NULL, row_cat TEXT, col_cat TEXT,
                it_domain TEXT, explanation TEXT, source_url TEXT, status TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS grids (
                id INTEGER PRIMARY KEY, play_date DATE, row_cats_json TEXT, col_cats_json TEXT,
                deck_json TEXT, is_solvable BOOLEAN);
            CREATE TABLE IF NOT EXISTS game_sessions (
                id INTEGER PRIMARY KEY, user_id INTEGER REFERENCES users(id),
                grid_id INTEGER REFERENCES grids(id), status TEXT, solve_time_sec INTEGER,
                moves_count INTEGER NOT NULL DEFAULT 0, started_at INTEGER);
            CREATE TABLE IF NOT EXISTS session_moves (
                id INTEGER PRIMARY KEY, session_id INTEGER REFERENCES game_sessions(id),
                card_id INTEGER REFERENCES cards(id), cell_row INTEGER, cell_col INTEGER,
                is_correct BOOLEAN);
            CREATE INDEX IF NOT EXISTS ix_moves_session ON session_moves(session_id);
        """)
        cols = {r["name"] for r in db.execute("PRAGMA table_info(game_sessions)")}
        if "started_at" not in cols:
            db.execute("ALTER TABLE game_sessions ADD COLUMN started_at INTEGER")
    yield


router = APIRouter(prefix="/api/sudoku", tags=["sudoku"], lifespan=lifespan)
moderator = Depends(require_role("moderator"))
Index = Annotated[int, Field(strict=True, ge=0, le=2)]
Identifier = Annotated[int, Field(strict=True, gt=0, le=2**63 - 1)]


class Move(BaseModel):
    session_id: Identifier
    grid_id: Identifier
    card_id: Identifier
    cell_row: Index
    cell_col: Index


class Card(BaseModel):
    title: Text
    row_cat: Text
    col_cat: Text
    it_domain: Text
    explanation: Text
    source_url: str = ""


@router.get("/daily")
def get_daily_grid(user=Depends(current_user)):
    with database(write=True) as db:
        grid, rows, cols, cards = active_grid(db)
        # Keep guest session IDs unpredictable and exactly representable in JavaScript.
        sid = secrets.randbelow(2**53 - 1) + 1
        db.execute("""INSERT INTO game_sessions(id,user_id,grid_id,status,solve_time_sec,moves_count,started_at)
                      VALUES(?,?,?,'in_progress',0,0,?)""", (sid, user["id"], grid["id"], int(time.time())))
    deck = [{k: card[k] for k in ("id", "title", "it_domain", "source_url")}
            for card in cards.values()]
    return {"grid_id": grid["id"], "play_date": grid["play_date"], "session_id": sid,
            "row_cats": rows, "col_cats": cols, "deck": deck}


@router.post("/move")
def make_move(body: Move, user=Depends(current_user)):
    with database(write=True) as db:
        session = db.execute("SELECT * FROM game_sessions WHERE id=? AND user_id IS ?",
                             (body.session_id, user["id"])).fetchone()
        if not session:
            raise HTTPException(404, "Партия не найдена")
        if session["status"] != "in_progress":
            raise HTTPException(409, "Партия завершена")
        grid, rows, cols, cards = active_grid(db)
        if session["grid_id"] != body.grid_id or grid["id"] != body.grid_id:
            raise HTTPException(409, "Сетка не соответствует активной партии")
        return evaluate(db, body, rows, cols, cards)


@router.post("/cards", status_code=201)
def create_card(body: Card, user=moderator):
    with database(write=True) as db:
        card = db.execute("""INSERT INTO cards
            (title,row_cat,col_cat,it_domain,explanation,source_url,status)
            VALUES(:title,:row_cat,:col_cat,:it_domain,:explanation,:source_url,'pending')""",
                          body.model_dump())
    return {"id": card.lastrowid, **body.model_dump(), "status": "pending"}


@router.patch("/cards/{card_id}/approve")
def approve_card(card_id: int, user=moderator):
    return approve("cards", card_id)


@router.get("/stats")
def sudoku_stats(user=Depends(current_user)):
    """Персональная статистика аккаунта для судоку 3×3."""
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
            """SELECT COUNT(*) AS total_moves, COALESCE(SUM(CASE WHEN is_correct=1 THEN 1 ELSE 0 END), 0) AS correct_moves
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
