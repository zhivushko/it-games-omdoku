from math import isclose

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, ConfigDict, Field, model_validator

from . import storage
from .access import current_user, require_admin
from .service import mark_recommended
from .stats import player_stats


router = APIRouter(prefix="/api", tags=["rating"])
admin = [Depends(require_admin)]


class Weights(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, allow_inf_nan=False)
    w_total_events: float = Field(ge=0, le=1)
    w_last_year_events: float = Field(ge=0, le=1)
    w_total_days: float = Field(ge=0, le=1)
    w_last_year_days: float = Field(ge=0, le=1)
    w_unique_audiences: float = Field(ge=0, le=1)

    @model_validator(mode="after")
    def normalized(self):
        if not isclose(sum(self.model_dump().values()), 1, abs_tol=1e-9):
            raise ValueError("Сумма пяти весов должна быть равна 1")
        return self


class Settings(BaseModel):
    model_config = ConfigDict(extra="forbid")
    weights: Weights


@router.get("/companies")
def list_companies(search: str = "", status: str | None = None,
                   limit: int = Query(1000, ge=1, le=1000),
                   offset: int = Query(0, ge=0), conn=Depends(storage.connection)):
    query = search.casefold().strip()
    items = [c for c in storage.ranking(conn)
             if (not status or c["accreditation_status"] == status) and
             (query in c["name"].casefold() or query in str(c["inn"]))]
    return {"items": items[offset:offset + limit], "total": len(items)}


@router.post("/companies/sync", dependencies=admin)
def sync_companies(conn=Depends(storage.connection)):
    try:
        return storage.sync(conn)
    except (OSError, ValueError, KeyError) as exc:
        raise HTTPException(422, "Не удалось прочитать реестр компаний") from exc


@router.get("/rating/weights", dependencies=admin, response_model=Settings)
def get_weights(conn=Depends(storage.connection)):
    return {"weights": storage.get_weights(conn)}


@router.put("/rating/weights", dependencies=admin, response_model=Settings)
def update_weights(settings: Settings, conn=Depends(storage.connection)):
    storage.save_weights(conn, settings.weights.model_dump())
    return settings


def annotate_calendar(conn, events):
    """Call on a page of serialized events before returning GET /api/events."""
    from sqlalchemy.orm import Session

    if isinstance(conn, Session):
        conn = conn.connection()
    return mark_recommended(events, storage.ranking(conn))


@router.get("/sudoku/stats")
def sudoku_stats(user=Depends(current_user), conn=Depends(storage.connection)):
    user_id = user["id"] if isinstance(user, dict) else user.id
    return player_stats(conn, user_id)
