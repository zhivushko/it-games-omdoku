import csv
import io
import json
from contextlib import asynccontextmanager
from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.concurrency import run_in_threadpool
from pydantic import BaseModel, ConfigDict, ValidationError, model_validator

from app.auth.db import approve, database, omsk_today
from app.auth.router import Text, current_user, require_role


@asynccontextmanager
async def lifespan(app):
    with database() as db:
        db.execute("""CREATE TABLE IF NOT EXISTS events (
            id INTEGER PRIMARY KEY, title TEXT NOT NULL, date_start DATE, date_end DATE,
            month_label TEXT, target_audience TEXT, description TEXT, organizer TEXT,
            status TEXT NOT NULL, created_by INTEGER REFERENCES users(id))""")
    yield


router = APIRouter(prefix="/api/events", tags=["events"], lifespan=lifespan)
moderator = Depends(require_role("moderator"))


class Event(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")
    title: Text
    date_start: date
    date_end: date | None = None
    month_label: str = ""
    target_audience: str = ""
    description: str = ""
    organizer: Text

    @model_validator(mode="after")
    def check_range(self):
        if self.date_end and self.date_end < self.date_start:
            raise ValueError("Дата окончания раньше начала")
        return self


fields = ", ".join(Event.model_fields)


def normalized(value):
    return " ".join(str(value or "").casefold().split())


def top_organizers(db):
    if not db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='companies'").fetchone():
        return set()
    db.create_function("normalize", 1, normalized)
    rows = db.execute("""SELECT name FROM companies
                         WHERE rating_score IS NOT NULL
                           AND normalize(region) IN ('омская область', 'омск', '55')
                           AND normalize(accreditation_status)='действует'
                         ORDER BY rating_score DESC, id LIMIT 10""")
    return {normalized(row["name"]) for row in rows if row["name"]}


def nearest(items, today):
    def distance(item):
        start = date.fromisoformat(item["date_start"])
        end = date.fromisoformat(item["date_end"]) if item["date_end"] else start
        return max((start - today).days, (today - end).days, 0), end < today

    dated = [item for item in items if item["date_start"]]
    return min(dated, key=distance)["id"] if dated else None


@router.get("")
def list_events(search: str = "", month_label: str = "", target_audience: str = "",
                organizer: str = "", date_from: date | None = None, date_to: date | None = None,
                user=Depends(current_user)):
    if date_from and date_to and date_from > date_to:
        raise HTTPException(422, "Некорректный диапазон дат")
    filters = {"month_label": month_label, "target_audience": target_audience, "organizer": organizer}
    query = normalized(search)
    items = []
    with database() as db:
        top = top_organizers(db)
        rows = db.execute(f"""SELECT id, {fields}, status FROM events
                              WHERE status='approved' ORDER BY date_start, id""")
        for row in rows:
            start = row["date_start"]
            end = row["date_end"] or start
            if date_from and (not end or end < date_from.isoformat()):
                continue
            if date_to and (not start or start > date_to.isoformat()):
                continue
            if any(normalized(v) not in normalized(row[k]) for k, v in filters.items()):
                continue
            if query and not any(query in normalized(row[k]) for k in Event.model_fields):
                continue
            items.append({**row, "is_recommended": normalized(row["organizer"]) in top})
    return {"items": items, "total": len(items), "nearest_event_id": nearest(items, omsk_today())}


def insert_event(db, event, status, uid):
    data = event.model_dump(mode="json")
    params = ", ".join(f":{k}" for k in data)
    return db.execute(f"""INSERT INTO events ({fields}, status, created_by)
                          VALUES ({params}, :status, :uid)""",
                      dict(data, status=status, uid=uid)).lastrowid


@router.post("", status_code=201)
def create_event(body: Event, user=moderator):
    with database(write=True) as db:
        event_id = insert_event(db, body, "approved", user["id"])
    return {"id": event_id, **body.model_dump(), "status": "approved"}


@router.put("/{event_id}")
def update_event(event_id: int, body: Event, user=moderator):
    data = body.model_dump(mode="json")
    assignments = ", ".join(f"{k}=:{k}" for k in data)
    with database(write=True) as db:
        row = db.execute(f"UPDATE events SET {assignments} WHERE id=:id RETURNING status",
                         dict(data, id=event_id)).fetchone()
        if not row:
            raise HTTPException(404, "Мероприятие не найдено")
    return {"id": event_id, **data, "status": row["status"]}


def import_events(raw, uid, is_json):
    try:
        try:
            text = raw.decode("utf-8-sig")
        except UnicodeDecodeError:
            text = raw.decode("cp1251")
        if is_json or text.lstrip().startswith(("[", "{")):
            rows = json.loads(text)
            if isinstance(rows, dict):
                rows = rows.get("items", [rows])
            if not isinstance(rows, list):
                raise ValueError
        else:
            header = text.partition("\n")[0]
            rows = list(csv.DictReader(io.StringIO(text), delimiter=";" if ";" in header else ",",
                                       strict=True))
            for row in rows:
                if not row.get("date_end"):
                    row["date_end"] = None
        if not rows:
            raise ValueError
        events = [Event.model_validate(row) for row in rows]
    except ValidationError as exc:
        raise HTTPException(422, exc.errors(include_context=False, include_input=False))
    except (ValueError, csv.Error):
        raise HTTPException(422, "Нужен непустой CSV или JSON по шаблону мероприятий")
    with database(write=True) as db:
        for event in events:
            insert_event(db, event, "pending", uid)
    return {"imported_count": len(events), "status": "pending"}


@router.post("/upload")
async def upload_events(request: Request, user=Depends(require_role("partner"))):
    """Файл в multipart-поле file, CSV или JSON-массив мероприятий в теле запроса."""
    content_type = request.headers.get("content-type", "")
    if content_type.startswith("multipart/form-data"):
        async with request.form() as form:
            file = form.get("file")
            if not file or isinstance(file, str):
                raise HTTPException(422, "Не указан файл")
            raw = await file.read()
    else:
        raw = await request.body()
    return await run_in_threadpool(import_events, raw, user["id"], "json" in content_type)


@router.get("/pending")
def list_pending_events(user=moderator):
    with database() as db:
        items = [dict(row) for row in db.execute("SELECT * FROM events WHERE status='pending' ORDER BY id")]
    return {"items": items, "total": len(items)}


@router.patch("/{event_id}/approve")
def approve_event(event_id: int, user=moderator):
    return approve("events", event_id)
