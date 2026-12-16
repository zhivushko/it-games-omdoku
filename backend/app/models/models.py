from datetime import date
from typing import Optional

from sqlalchemy import Boolean, Date, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.database import Base


class User(Base):
    """Учётная запись игрока платформы «ОмДоку»."""

    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    username: Mapped[str] = mapped_column(String(120), unique=True, nullable=False, index=True)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    role: Mapped[str] = mapped_column(String(20), nullable=False, default="player")
    full_name: Mapped[str] = mapped_column(String(255), nullable=False, default="")

    game_sessions: Mapped[list["GameSession"]] = relationship("GameSession", back_populates="user")
    stats: Mapped[Optional["UserStats"]] = relationship(
        "UserStats", back_populates="user", uselist=False, cascade="all, delete-orphan"
    )


class Card(Base):
    """Профориентационная карточка для сетки 3×3 «ОмДоку»."""

    __tablename__ = "cards"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    title: Mapped[str] = mapped_column(String(255), nullable=False, index=True)
    row_cat: Mapped[str] = mapped_column(String(150), nullable=False, index=True)
    col_cat: Mapped[str] = mapped_column(String(150), nullable=False, index=True)
    it_domain: Mapped[str] = mapped_column(String(150), nullable=False, index=True)
    explanation: Mapped[str] = mapped_column(Text, nullable=False, default="")
    source_url: Mapped[str] = mapped_column(String(500), nullable=False, default="")
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="approved", index=True)


class Grid(Base):
    """Игровая сетка 3×3 с фактами по строкам и столбцам."""

    __tablename__ = "grids"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    title: Mapped[str] = mapped_column(String(200), nullable=False, default="Сетка 3×3")
    play_date: Mapped[date] = mapped_column(Date, unique=True, nullable=False, index=True)
    row_cats_json: Mapped[str] = mapped_column(Text, nullable=False)
    col_cats_json: Mapped[str] = mapped_column(Text, nullable=False)
    deck_json: Mapped[str] = mapped_column(Text, nullable=False)
    row_facts_json: Mapped[str] = mapped_column(Text, nullable=False, default="[]")
    col_facts_json: Mapped[str] = mapped_column(Text, nullable=False, default="[]")
    is_solvable: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)


class GameSession(Base):
    """Игровая партия в режиме «Сетка 3×3»."""

    __tablename__ = "game_sessions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[Optional[int]] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True
    )
    grid_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("grids.id", ondelete="CASCADE"), nullable=False, index=True
    )
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="in_progress")
    solve_time_sec: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    moves_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    started_at: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)

    user: Mapped[Optional["User"]] = relationship("User", back_populates="game_sessions")


class SessionMove(Base):
    """Отдельный ход игрока внутри партии."""

    __tablename__ = "session_moves"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    session_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("game_sessions.id", ondelete="CASCADE"), nullable=False, index=True
    )
    card_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("cards.id", ondelete="CASCADE"), nullable=False
    )
    cell_row: Mapped[int] = mapped_column(Integer, nullable=False)
    cell_col: Mapped[int] = mapped_column(Integer, nullable=False)
    is_correct: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)


class UserStats(Base):
    """Агрегированная статистика игрока."""

    __tablename__ = "user_stats"

    user_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    games_played: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    wins_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    avg_solve_time_sec: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    best_solve_time_sec: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    intellect_rating: Mapped[int] = mapped_column(Integer, nullable=False, default=1000)
    current_streak_days: Mapped[int] = mapped_column(Integer, nullable=False, default=0)

    user: Mapped["User"] = relationship("User", back_populates="stats")


class WordlePuzzle(Base):
    """Слово для режима Wordle («ИТ-слово»)."""

    __tablename__ = "wordle_puzzles"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    word: Mapped[str] = mapped_column(String(10), unique=True, nullable=False)
    hint: Mapped[str] = mapped_column(String(255), nullable=False)
    explanation: Mapped[str] = mapped_column(Text, nullable=False)
    omsk_fact: Mapped[str] = mapped_column(Text, nullable=False, default="")


class SituationCase(Base):
    """Кейс для режима «Ситуации»."""

    __tablename__ = "situation_cases"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    title: Mapped[str] = mapped_column(String(255), unique=True, nullable=False)
    context: Mapped[str] = mapped_column(Text, nullable=False)
    slots_json: Mapped[str] = mapped_column(Text, nullable=False)
    cards_json: Mapped[str] = mapped_column(Text, nullable=False)
    solution_json: Mapped[str] = mapped_column(Text, nullable=False)
    explanation: Mapped[str] = mapped_column(Text, nullable=False)


class GameActivity(Base):
    """Журнал завершённых игр (Wordle, Ситуации, Тест) для единого рейтинга интеллекта."""

    __tablename__ = "game_activity"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    game_type: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    is_win: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    score: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    meta_json: Mapped[str] = mapped_column(Text, nullable=False, default="{}")
    created_at: Mapped[int] = mapped_column(Integer, nullable=False, default=0)


class Opportunity(Base):
    """Вакансии, стажировки и практики в ИТ-экосистеме Омска («Мои возможности»)."""

    __tablename__ = "opportunities"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    title: Mapped[str] = mapped_column(String(255), unique=True, nullable=False)
    company: Mapped[str] = mapped_column(String(150), nullable=False)
    kind: Mapped[str] = mapped_column(String(40), nullable=False)  # Стажировка / Практика / Вакансия
    direction: Mapped[str] = mapped_column(String(80), nullable=False)
    work_format: Mapped[str] = mapped_column(String(80), nullable=False)
    stack_json: Mapped[str] = mapped_column(Text, nullable=False, default="[]")
    description: Mapped[str] = mapped_column(Text, nullable=False)
    min_rating: Mapped[int] = mapped_column(Integer, nullable=False, default=1000)
