from typing import Optional

from pydantic import BaseModel, ConfigDict


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    username: str
    full_name: str
    role: str


class CardOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    it_domain: str
    source_url: str = ""


class GridOut(BaseModel):
    grid_id: int
    title: str
    play_date: str
    session_id: int
    row_cats: list[str]
    col_cats: list[str]
    deck: list[CardOut]


class MoveRequest(BaseModel):
    session_id: int
    grid_id: int
    card_id: int
    cell_row: int
    cell_col: int


class UserStatsOut(BaseModel):
    games_played: int = 0
    wins_count: int = 0
    win_rate_pct: float = 0.0
    accuracy_pct: float = 0.0
    avg_solve_time_sec: float = 0.0
    best_solve_time_sec: Optional[int] = None
    intellect_rating: int = 1000
    current_streak_days: int = 0
