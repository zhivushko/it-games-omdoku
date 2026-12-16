"""SQLAlchemy storage for the rating module."""
import csv
import os
from pathlib import Path

from sqlalchemy import (Column, Float, Integer, MetaData, String, Table,
                        create_engine, inspect, select)
from sqlalchemy.dialects.sqlite import insert

from .service import WEIGHTS, rank

ROOT = Path(__file__).resolve().parents[2]
DATA = (ROOT / "data" if (ROOT / "data").exists() else ROOT.parent / "data")
REGISTRY = DATA / "Приложение 2.csv"
engine = create_engine(os.getenv("DATABASE_URL", f"sqlite:///{DATA / 'omskodoku.db'}"))
metadata = MetaData()
companies = Table("companies", metadata, Column("id", Integer, primary_key=True),
                  Column("inn", String, unique=True, nullable=False),
                  Column("name", String), Column("region", String),
                  Column("accreditation_status", String),
                  Column("rating_score", Float, default=0.0))
weights = Table("rating_weights", metadata, Column("id", Integer, primary_key=True),
                *(Column(key, Float, nullable=False) for key in WEIGHTS))


def read_registry(path):
    selected = {}
    with path.open(encoding="cp1251", newline="") as stream:
        reader = csv.DictReader(stream, delimiter=";")
        for raw in reader:
            row = {k.lower(): (v or "").strip() for k, v in raw.items() if k}
            inn = row["inn"]
            if inn.startswith("55") and inn.isdigit() and len(inn) in (10, 12):
                if row["status"] == "Действует":
                    selected[inn] = dict(inn=inn, name=row["name_organization"],
                                         region="Омская область", accreditation_status="Действует")
    if not selected:
        raise ValueError("Нет действующих компаний Омской области")
    return selected


def sync(conn, path=REGISTRY):
    rows = read_registry(path)
    existing = set(conn.scalars(select(companies.c.inn)))
    # Keep local identities stable, even if an accreditation is revoked.
    conn.execute(companies.update().where(companies.c.inn.like("55%"), companies.c.inn.not_in(list(rows)))
                 .values(accreditation_status="Неактивна", rating_score=0))
    stmt = insert(companies)
    conn.execute(stmt.on_conflict_do_update(
        index_elements=["inn"], set_={k: stmt.excluded[k] for k in companies.c.keys()
                                     if k not in ("id", "inn", "rating_score")}), list(rows.values()))
    return dict(processed=len(rows), created=len(rows.keys() - existing),
                updated=len(rows.keys() & existing), status="ok")


def connection():
    metadata.create_all(engine)
    with engine.begin() as conn:
        yield conn


def get_weights(conn):
    row = conn.execute(select(weights).where(weights.c.id == 1)).mappings().first()
    return {k: row[k] for k in WEIGHTS} if row else WEIGHTS.copy()


def save_weights(conn, values):
    conn.execute(insert(weights).values(id=1, **values).on_conflict_do_update(
        index_elements=["id"], set_=values))


def ranking(conn):
    if conn.scalar(select(companies.c.id).limit(1)) is None and REGISTRY.exists():
        sync(conn)
    rows = conn.execute(select(companies).where(
        companies.c.accreditation_status == "Действует", companies.c.inn.like("55%"))).mappings().all()
    events = []
    if inspect(conn).has_table("events"):
        table = Table("events", MetaData(), autoload_with=conn)
        events = conn.execute(select(table).where(table.c.status == "approved")).mappings()
    return rank(rows, events, get_weights(conn))
