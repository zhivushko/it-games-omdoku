from datetime import date
from typing import Optional

from sqlalchemy import Boolean, Date, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.database import Base


class User(Base):
    """Учётная запись пользователя платформы (RBAC: guest, partner, moderator, admin)."""

    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    username: Mapped[str] = mapped_column(String(100), unique=True, nullable=False, index=True)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    role: Mapped[str] = mapped_column(String(20), nullable=False, default="guest")
    full_name: Mapped[str] = mapped_column(String(255), nullable=False, default="")

    events: Mapped[list["Event"]] = relationship("Event", back_populates="creator")
    game_sessions: Mapped[list["GameSession"]] = relationship("GameSession", back_populates="user")
    stats: Mapped[Optional["UserStats"]] = relationship(
        "UserStats", back_populates="user", uselist=False, cascade="all, delete-orphan"
    )


class Event(Base):
    """Мероприятие календарного графика ИТ-профориентации Омской области."""

    __tablename__ = "events"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    title: Mapped[str] = mapped_column(String(500), nullable=False, index=True)
    date_start: Mapped[Optional[date]] = mapped_column(Date, nullable=True, index=True)
    date_end: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    month_label: Mapped[str] = mapped_column(String(100), nullable=False, default="", index=True)
    target_audience: Mapped[str] = mapped_column(String(500), nullable=False, default="")
    description: Mapped[str] = mapped_column(Text, nullable=False, default="")
    organizer: Mapped[str] = mapped_column(String(500), nullable=False, default="", index=True)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="approved", index=True)
    created_by: Mapped[Optional[int]] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )

    creator: Mapped[Optional["User"]] = relationship("User", back_populates="events")


class Company(Base):
    """Аккредитованная ИТ-компания Омской области из реестра Минцифры (Приложение 2.csv)."""

    __tablename__ = "companies"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    inn: Mapped[str] = mapped_column(String(20), unique=True, nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(500), nullable=False, index=True)
    region: Mapped[str] = mapped_column(String(150), nullable=False, default="Омская область")
    accreditation_status: Mapped[str] = mapped_column(String(50), nullable=False, default="Действует")
    rating_score: Mapped[float] = mapped_column(Float, nullable=False, default=0.0, index=True)


class RatingWeights(Base):
    """Настраиваемые весовые коэффициенты w1..w5 для расчёта рейтинга ТОП-10 ИТ-компаний."""

    __tablename__ = "rating_weights"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    w_total_events: Mapped[float] = mapped_column(Float, nullable=False, default=0.2)
    w_last_year_events: Mapped[float] = mapped_column(Float, nullable=False, default=0.25)
    w_total_days: Mapped[float] = mapped_column(Float, nullable=False, default=0.15)
    w_last_year_days: Mapped[float] = mapped_column(Float, nullable=False, default=0.2)
    w_unique_audiences: Mapped[float] = mapped_column(Float, nullable=False, default=0.2)


class Card(Base):
    """Профориентационная карточка судоку 3×3 по ИТ-направлениям Омска."""

    __tablename__ = "cards"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    row_cat: Mapped[str] = mapped_column(String(120), nullable=False)
    col_cat: Mapped[str] = mapped_column(String(120), nullable=False)
    it_domain: Mapped[str] = mapped_column(String(120), nullable=False, index=True)
    explanation: Mapped[str] = mapped_column(Text, nullable=False, default="")
    source_url: Mapped[str] = mapped_column(String(500), nullable=False, default="")
    status: Mapped[str] = mapped_column(String(30), nullable=False, default="approved", index=True)

    moves: Mapped[list["SessionMove"]] = relationship("SessionMove", back_populates="card")


class Grid(Base):
    """Решаемая ежедневная сетка судоку 3×3 с ограниченной колодой из 9 карточек."""

    __tablename__ = "grids"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    play_date: Mapped[date] = mapped_column(Date, unique=True, nullable=False, index=True)
    row_cats_json: Mapped[str] = mapped_column(Text, nullable=False)
    col_cats_json: Mapped[str] = mapped_column(Text, nullable=False)
    deck_json: Mapped[str] = mapped_column(Text, nullable=False)
    is_solvable: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)

    sessions: Mapped[list["GameSession"]] = relationship(
        "GameSession", back_populates="grid", cascade="all, delete-orphan"
    )


class GameSession(Base):
    """Игровая партия прохождения сетки судоку 3×3."""

    __tablename__ = "game_sessions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[Optional[int]] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True
    )
    grid_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("grids.id", ondelete="CASCADE"), nullable=False, index=True
    )
    status: Mapped[str] = mapped_column(String(30), nullable=False, default="in_progress")
    solve_time_sec: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    moves_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)

    user: Mapped[Optional["User"]] = relationship("User", back_populates="game_sessions")
    grid: Mapped["Grid"] = relationship("Grid", back_populates="sessions")
    moves: Mapped[list["SessionMove"]] = relationship(
        "SessionMove", back_populates="session", cascade="all, delete-orphan"
    )


class SessionMove(Base):
    """Журнал отдельных ходов внутри игровой партии судоку 3×3."""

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
    is_correct: Mapped[bool] = mapped_column(Boolean, nullable=False)

    session: Mapped["GameSession"] = relationship("GameSession", back_populates="moves")
    card: Mapped["Card"] = relationship("Card", back_populates="moves")


class UserStats(Base):
    """Агрегированная витрина статистики игрока судоку 3×3."""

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
