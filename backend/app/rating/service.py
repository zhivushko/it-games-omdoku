"""One global ranking for the company list and the calendar."""
import re
from collections import defaultdict
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal

DEFAULTS = dict(total_events=0.2, last_year_events=0.25, total_days=0.15,
                last_year_days=0.2, unique_audiences=0.2)
WEIGHTS = {"w_" + k: v for k, v in DEFAULTS.items()}
OMSK = timezone(timedelta(hours=6))


def _date(value):
    if isinstance(value, datetime):
        return value.date()
    if isinstance(value, date):
        return value
    if value:
        try:
            return date.fromisoformat(str(value)[:10])
        except ValueError:
            return None


def _name(value):
    value = str(value or "").casefold().replace("ё", "е")
    value = re.sub(r"общество\s+с\s+ограниченной\s+ответственностью", "ооо", value)
    return " ".join(re.findall(r"\w+", value))


class Organizers:
    """Prefer stable identifiers. Ambiguous names must not earn any points."""
    def __init__(self, companies):
        self.ids = {}
        self.names = defaultdict(set)
        for company in companies:
            inn = str(company["inn"])
            self.ids[str(company["id"])] = inn
            self.names[_name(company["name"])].add(inn)
        self.inns = set(self.ids.values())

    def resolve(self, event):
        inn = event.get("company_inn") or event.get("organizer_inn")
        if inn:
            return {str(inn)} & self.inns
        if event.get("company_id") is not None:
            return {self.ids.get(str(event["company_id"]))} & self.inns
        result = set()
        for part in re.split(r"[;\n]+", event.get("organizer") or event.get("responsible") or ""):
            numbers = re.findall(r"\b\d{10}(?:\d{2})?\b", part)
            if numbers:
                result.update(self.inns.intersection(numbers))
            elif part.strip():
                matches = self.names.get(_name(part), set())
                if len(matches) == 1:
                    result.update(matches)
        return result


def rank(companies, events, weights, today=None):
    today = today or datetime.now(OMSK).date()
    # (previous anniversary, today], including leap years.
    try:
        anniversary = today.replace(year=today.year - 1)
    except ValueError:
        anniversary = today.replace(year=today.year - 1, day=28)
    first = anniversary + timedelta(days=1)
    index = Organizers(companies)
    metrics = {inn: dict.fromkeys(DEFAULTS, 0) for inn in index.inns}
    audiences = defaultdict(set)
    for event in events:
        if event.get("status") != "approved":
            continue
        start = _date(event.get("date_start") or event.get("start_date"))
        end = _date(event.get("date_end") or event.get("end_date")) or start
        groups = event.get("target_audience") or event.get("participants") or ""
        if isinstance(groups, str):
            groups = re.split("[,;\n]+", groups)
        for inn in index.resolve(event):
            m = metrics[inn]
            m["total_events"] += 1
            audiences[inn].update(_name(g) for g in groups if _name(g))
            if start and end >= start:
                m["total_days"] += (end - start).days + 1
                days = (min(today, end) - max(first, start)).days + 1
                if days > 0:
                    m["last_year_events"] += 1
                    m["last_year_days"] += days
    result = []
    for company in companies:
        inn = str(company["inn"])
        m = metrics[inn]
        m["unique_audiences"] = len(audiences[inn])
        score = sum(Decimal(str(weights["w_" + k])) * v for k, v in m.items())
        result.append({**company, "metrics": m, "rating_score": score})
    result.sort(key=lambda c: (-c["rating_score"], str(c["inn"])))
    for place, company in enumerate(result, 1):
        company.update(rank=place, is_top10=place <= 10,
                       rating_score=float(company["rating_score"]))
    return result


def mark_recommended(events, ranking):
    index = Organizers(ranking)
    top = {str(c["inn"]) for c in ranking if c["is_top10"]}
    return [{**e, "is_recommended": e.get("status") == "approved"
             and bool(index.resolve(e) & top)} for e in events]
