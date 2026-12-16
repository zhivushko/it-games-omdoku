import calendar
import re
from datetime import date
from pathlib import Path
from typing import Any, Optional

from docx import Document
from sqlalchemy.orm import Session

from app.models.database import get_data_dir
from app.models.models import Event

MONTH_MAP = {
    "январь": 1,
    "января": 1,
    "февраль": 2,
    "февраля": 2,
    "март": 3,
    "марта": 3,
    "апрель": 4,
    "апреля": 4,
    "май": 5,
    "мая": 5,
    "июнь": 6,
    "июня": 6,
    "июль": 7,
    "июля": 7,
    "август": 8,
    "августа": 8,
    "сентябрь": 9,
    "сентября": 9,
    "октябрь": 10,
    "октября": 10,
    "ноябрь": 11,
    "ноября": 11,
    "декабрь": 12,
    "декабря": 12,
}

_MONTH_SECTION_RE = re.compile(
    r"^(январь|февраль|март|апрель|май|июнь|июль|август|сентябрь|октябрь|ноябрь|декабрь)\s+(\d{4})\s*г?\.?$",
    re.IGNORECASE,
)


def _clean_text(value: str) -> str:
    return " ".join((value or "").replace("\xa0", " ").split())


def _month_bounds(year: int, month: int) -> tuple[date, date]:
    last_day = calendar.monthrange(year, month)[1]
    return date(year, month, 1), date(year, month, last_day)


def _extract_year_month(month_label: str) -> tuple[int, int]:
    cleaned = _clean_text(month_label).lower()
    m = _MONTH_SECTION_RE.match(cleaned)
    if m:
        return int(m.group(2)), MONTH_MAP[m.group(1)]
    year_m = re.search(r"(\d{4})", cleaned)
    year = int(year_m.group(1)) if year_m else 2027
    for name, num in MONTH_MAP.items():
        if name in cleaned:
            return year, num
    return year, 9


def _parse_event_dates(raw_dates: str, month_label: str) -> tuple[Optional[date], Optional[date]]:
    """Parse Russian date ranges from Приложение 1.docx into (date_start, date_end)."""
    text = _clean_text(raw_dates).lower()
    base_year, base_month = _extract_year_month(month_label)

    if not text or "в течение месяца" in text:
        return _month_bounds(base_year, base_month)

    if "в течение года" in text:
        # Academic year 2027/2028 starting at the section month
        end_year = base_year + 1 if base_month >= 9 else base_year
        return date(base_year, base_month, 1), date(end_year, 8, 31)

    year_match = re.search(r"(\d{4})", text)
    year = int(year_match.group(1)) if year_match else base_year

    # Pattern 1: "18 сентября - 8 октября 2027 г." or "15 января – 4 февраля 2028 г."
    m = re.search(
        r"(\d{1,2})\s+([а-яё]+)\s*[-–—]\s*(\d{1,2})\s+([а-яё]+)",
        text,
    )
    if m and m.group(2) in MONTH_MAP and m.group(4) in MONTH_MAP:
        d1, m1 = int(m.group(1)), MONTH_MAP[m.group(2)]
        d2, m2 = int(m.group(3)), MONTH_MAP[m.group(4)]
        y2 = year
        y1 = y2 - 1 if m1 > m2 else y2
        return date(y1, m1, d1), date(y2, m2, d2)

    # Pattern 2: "1-24 ноября 2027 г." or "11-31 марта 2028 г."
    m = re.search(r"(\d{1,2})\s*[-–—]\s*(\d{1,2})\s+([а-яё]+)", text)
    if m and m.group(3) in MONTH_MAP:
        d1, d2, month_num = int(m.group(1)), int(m.group(2)), MONTH_MAP[m.group(3)]
        return date(year, month_num, d1), date(year, month_num, d2)

    # Pattern 3: "3 октября 2027 г."
    m = re.search(r"(\d{1,2})\s+([а-яё]+)", text)
    if m and m.group(2) in MONTH_MAP:
        d1, month_num = int(m.group(1)), MONTH_MAP[m.group(2)]
        dt = date(year, month_num, d1)
        return dt, dt

    # Pattern 4: Month names only, e.g. "Октябрь", "Февраль  март", "Апрель  декабрь"
    found_months = [
        MONTH_MAP[token]
        for token in re.findall(r"[а-яё]+", text)
        if token in MONTH_MAP
    ]
    if len(found_months) >= 2:
        m1, m2 = found_months[0], found_months[-1]
        y1 = base_year
        y2 = y1 + 1 if m2 < m1 else y1
        start_dt, _ = _month_bounds(y1, m1)
        _, end_dt = _month_bounds(y2, m2)
        return start_dt, end_dt
    if len(found_months) == 1:
        return _month_bounds(year, found_months[0])

    return _month_bounds(base_year, base_month)


def parse_events_from_docx(docx_path: Optional[Path | str] = None) -> list[dict[str, Any]]:
    """Extract all events from Приложение 1.docx into normalized dicts."""
    path = Path(docx_path) if docx_path else get_data_dir() / "Приложение 1.docx"
    if not path.exists():
        raise FileNotFoundError(f"DOCX file not found: {path}")

    doc = Document(str(path))
    parsed_events: list[dict[str, Any]] = []
    current_month_label = ""

    for table in doc.tables:
        for row in table.rows:
            seen_tcs: set[int] = set()
            unique_cells: list[str] = []
            for cell in row.cells:
                tc_id = id(cell._tc)
                if tc_id not in seen_tcs:
                    seen_tcs.add(tc_id)
                    unique_cells.append(_clean_text(cell.text))

            non_empty = [c for c in unique_cells if c]
            if not non_empty:
                continue

            # Detect month header row (e.g. "Сентябрь 2027 г." or ["", "Апрель 2028 г."])
            if len(non_empty) == 1 and _MONTH_SECTION_RE.match(non_empty[0]):
                current_month_label = non_empty[0]
                continue

            # Skip table header row
            if "наименование мероприятия" in non_empty[0].lower() or (
                len(unique_cells) > 1 and "наименование мероприятия" in unique_cells[1].lower()
            ):
                continue

            if len(unique_cells) < 6:
                continue

            title = unique_cells[1]
            if not title:
                continue

            raw_dates = unique_cells[2]
            target_audience = unique_cells[3].rstrip(",").strip()
            description = unique_cells[4]
            organizer = unique_cells[5]
            date_start, date_end = _parse_event_dates(raw_dates, current_month_label)

            parsed_events.append(
                {
                    "title": title,
                    "date_start": date_start,
                    "date_end": date_end,
                    "month_label": current_month_label,
                    "target_audience": target_audience,
                    "description": description,
                    "organizer": organizer,
                    "status": "approved",
                    "created_by": None,
                }
            )

    return parsed_events


def seed_events_from_docx(
    db: Session,
    docx_path: Optional[Path | str] = None,
) -> int:
    """Load events from Приложение 1.docx into events table without duplicates."""
    items = parse_events_from_docx(docx_path=docx_path)
    existing_keys = {
        (row[0], row[1])
        for row in db.query(Event.title, Event.month_label).all()
    }

    inserted = 0
    for item in items:
        key = (item["title"], item["month_label"])
        if key in existing_keys:
            continue
        db.add(Event(**item))
        existing_keys.add(key)
        inserted += 1

    if inserted:
        db.commit()
    return inserted
