"""Sudoku statistics. All writes participate in the caller's transaction."""
from datetime import datetime, timedelta

from sqlalchemy import (Column, Float, Integer, MetaData, Table, event, func,
                        inspect, select)
from sqlalchemy.dialects.sqlite import insert
from sqlalchemy.orm import Session

from .service import OMSK, _date

FAST_SECONDS = 60
SPEED_BONUS = 5
CLEAN_BONUS = 5

user_stats = Table(
    "user_stats", MetaData(),
    Column("user_id", Integer, primary_key=True),
    Column("games_played", Integer),
    Column("wins_count", Integer),
    Column("avg_solve_time_sec", Float),
    Column("best_solve_time_sec", Integer),
    Column("intellect_rating", Integer),
    Column("current_streak_days", Integer),
)


def _sessions(conn, user_id):
    """Aggregate moves first so one session counts exactly once."""
    tables = set(inspect(conn).get_table_names())
    if "game_sessions" not in tables:
        return []
    meta = MetaData()
    sessions = Table("game_sessions", meta, autoload_with=conn)
    stmt = select(sessions.c.status, sessions.c.solve_time_sec).select_from(sessions)
    if "grids" in tables:
        grids = Table("grids", meta, autoload_with=conn)
        stmt = stmt.add_columns(grids.c.play_date).outerjoin(
            grids, sessions.c.grid_id == grids.c.id)
    if "session_moves" in tables:
        moves = Table("session_moves", meta, autoload_with=conn)
        clean = (select(moves.c.session_id,
                        func.min(func.coalesce(moves.c.is_correct, 0)).label("clean"))
                 .group_by(moves.c.session_id).subquery())
        stmt = stmt.add_columns(clean.c.clean).outerjoin(
            clean, sessions.c.id == clean.c.session_id)
    return conn.execute(stmt.where(sessions.c.user_id == user_id)).mappings()


def player_stats(conn, user_id, today=None):
    today = today or datetime.now(OMSK).date()
    times, days = [], set()
    played = wins = bonus = 0
    for row in _sessions(conn, user_id):
        played += 1
        if row["status"] != "won":
            continue
        wins += 1
        seconds = row["solve_time_sec"]
        if seconds is not None and seconds >= 0:
            times.append(seconds)
            if seconds <= FAST_SECONDS:
                bonus += SPEED_BONUS
        # A missing move log is not proof of an error-free game.
        if row.get("clean") == 1:
            bonus += CLEAN_BONUS
        days.add(_date(row.get("play_date")))
    streak = 0
    cursor = today if today in days else today - timedelta(days=1)
    while cursor in days:
        streak += 1
        cursor -= timedelta(days=1)
    return dict(games_played=played, wins_count=wins,
                avg_solve_time_sec=round(sum(times) / len(times), 2) if times else 0.0,
                best_solve_time_sec=min(times, default=None),
                intellect_rating=1000 + 25 * wins + bonus, current_streak_days=streak)


def recalculate_user_stats(db, user_id, today=None):
    """For SQL/Core callers: run after recording the winning move, before commit."""
    if isinstance(db, Session):
        db.flush()
        db = db.connection()
    values = player_stats(db, user_id, today)
    user_stats.create(db, checkfirst=True)
    db.execute(insert(user_stats).values(user_id=user_id, **values)
               .on_conflict_do_update(index_elements=["user_id"], set_=values))
    return values


@event.listens_for(Session, "after_flush")
def _persist_wins(session, flush_context):
    """ORM path: the final session and move are visible in this transaction."""
    users = set()
    for obj in session.new.union(session.dirty):
        state = inspect(obj)
        if state.mapper.local_table.name != "game_sessions":
            continue
        if obj.user_id is None or getattr(obj.status, "value", obj.status) != "won":
            continue
        if obj in session.new or state.attrs.status.history.has_changes():
            users.add(obj.user_id)
    for user_id in users:
        recalculate_user_stats(session.connection(), user_id)
