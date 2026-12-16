from datetime import date
from typing import Literal, Optional

from pydantic import BaseModel, ConfigDict, Field


UserRole = Literal["guest", "partner", "moderator", "admin"]
EventStatus = Literal["approved", "pending"]
GameStatus = Literal["in_progress", "won", "deadlock"]
CardStatus = Literal["draft", "review", "approved", "archived"]


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    username: str
    full_name: str
    role: str


class UserCreate(BaseModel):
    username: str = Field(..., min_length=1, max_length=100)
    password: str = Field(..., min_length=1, max_length=255)
    full_name: str = Field("", max_length=255)
    role: UserRole = "partner"


class EventBase(BaseModel):
    title: str = Field(..., min_length=1, max_length=500)
    date_start: Optional[date] = None
    date_end: Optional[date] = None
    month_label: str = Field("", max_length=100)
    target_audience: str = Field("", max_length=500)
    description: str = ""
    organizer: str = Field("", max_length=500)


class EventCreate(EventBase):
    pass


class EventUpdate(BaseModel):
    title: Optional[str] = Field(None, min_length=1, max_length=500)
    date_start: Optional[date] = None
    date_end: Optional[date] = None
    month_label: Optional[str] = Field(None, max_length=100)
    target_audience: Optional[str] = Field(None, max_length=500)
    description: Optional[str] = None
    organizer: Optional[str] = Field(None, max_length=500)


class EventOut(EventBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    status: str
    created_by: Optional[int] = None
    is_recommended: bool = False


class CompanyMetricsOut(BaseModel):
    total_events: int = 0
    last_year_events: int = 0
    total_days: int = 0
    last_year_days: int = 0
    unique_audiences: int = 0


class CompanyOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    inn: str
    name: str
    region: str
    accreditation_status: str
    rating_score: float
    is_top10: bool = False
    metrics: CompanyMetricsOut = Field(default_factory=CompanyMetricsOut)


class RatingWeightsSchema(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    w_total_events: float = Field(0.2, ge=0.0)
    w_last_year_events: float = Field(0.25, ge=0.0)
    w_total_days: float = Field(0.15, ge=0.0)
    w_last_year_days: float = Field(0.2, ge=0.0)
    w_unique_audiences: float = Field(0.2, ge=0.0)


class CardCreate(BaseModel):
    title: str = Field(..., min_length=1, max_length=255)
    row_cat: str = Field(..., min_length=1, max_length=120)
    col_cat: str = Field(..., min_length=1, max_length=120)
    it_domain: str = Field(..., min_length=1, max_length=120)
    explanation: str = ""
    source_url: str = Field("", max_length=500)


class CardOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    it_domain: str
    source_url: str
    row_cat: Optional[str] = None
    col_cat: Optional[str] = None
    explanation: Optional[str] = None
    status: Optional[str] = None


class GridDailyOut(BaseModel):
    grid_id: int
    play_date: date
    row_cats: list[str]
    col_cats: list[str]
    deck: list[CardOut]


class MoveRequest(BaseModel):
    session_id: Optional[int] = None
    grid_id: int
    card_id: int
    cell_row: int = Field(..., ge=0, le=2)
    cell_col: int = Field(..., ge=0, le=2)
    solve_time_sec: Optional[int] = Field(None, ge=0)


class MoveResponse(BaseModel):
    session_id: Optional[int] = None
    is_correct: bool
    explanation: str
    game_status: GameStatus
    it_domain: str


class UserStatsOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    games_played: int = 0
    wins_count: int = 0
    avg_solve_time_sec: float = 0.0
    best_solve_time_sec: Optional[int] = None
    intellect_rating: int = 1000
    current_streak_days: int = 0
