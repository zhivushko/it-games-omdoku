"""Run from backend: python -m unittest app.rating.test_rating -v."""
import os
import unittest
from unittest.mock import patch
import jwt
from time import time
from datetime import date

from fastapi import FastAPI, Header, HTTPException
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.pool import StaticPool

from . import storage
from .access import current_user, database_user
from .router import annotate_calendar, require_admin, router
from .service import DEFAULTS, WEIGHTS, mark_recommended, rank


class RatingTests(unittest.TestCase):
    def setUp(self):
        self.company = dict(id=1, inn="5500000001", name='ООО "Альфа"')
        self.event = dict(organizer="Общество с ограниченной ответственностью «Альфа»",
                          status="approved", target_audience="Вузы, СПО; вузы",
                          date_start="2025-12-15", date_end="2025-12-18")

    def test_intersection_and_moderation(self):
        events = [self.event, dict(self.event, status="pending"),
                  dict(self.event, date_start="2026-12-16", date_end="2026-12-17"),
                  dict(self.event, date_start="2027-01-01", date_end=None)]
        result = rank([self.company], events, WEIGHTS, date(2026, 12, 16))[0]
        self.assertEqual(list(result["metrics"].values()), [3, 2, 7, 3, 2])
        self.assertEqual(result["rating_score"], 3.15)

    def test_leap_year_and_missing_dates(self):
        events = [dict(self.event, date_start=d, date_end=None)
                  for d in ("2023-02-28", "2023-03-01", "2024-02-29", None)]
        result = rank([self.company], events, WEIGHTS, date(2024, 2, 29))[0]
        self.assertEqual(list(result["metrics"].values()), [4, 2, 3, 2, 2])

    def test_multiple_organizers_and_ambiguous_names(self):
        other = dict(self.company, id=2, inn="5500000002")
        rows = rank([other, self.company], [self.event], WEIGHTS)
        self.assertEqual([r["rating_score"] for r in rows], [0, 0])
        events = [dict(self.event, responsible="ИНН 5500000001; ООО Б", organizer=""),
                  dict(self.event, company_id=2, status="pending"), self.event]
        self.assertEqual([e["is_recommended"] for e in mark_recommended(events, rows)],
                         [True, False, False])


class ApiTests(unittest.TestCase):
    def setUp(self):
        engine = create_engine("sqlite://", poolclass=StaticPool,
                               connect_args={"check_same_thread": False})
        self.addCleanup(engine.dispose)
        storage.metadata.create_all(engine)
        self.conn = engine.connect()
        self.addCleanup(self.conn.close)
        app = FastAPI()
        app.include_router(router)

        def guard(authorization: str = Header("")):
            if authorization != "test-admin":
                raise HTTPException(403)

        app.dependency_overrides[require_admin] = guard
        app.dependency_overrides[storage.connection] = lambda: self.conn
        self.client = TestClient(app)
        self.addCleanup(self.client.close)
        self.admin = {"Authorization": "test-admin"}

    def test_permissions_and_validation(self):
        for method, url in [("GET", "rating/weights"), ("PUT", "rating/weights"),
                            ("POST", "companies/sync")]:
            self.assertEqual(self.client.request(method, "/api/"+url).status_code, 403)
        for val in (-1, 0.9, "0.2", True):
            response = self.client.put("/api/rating/weights", headers=self.admin,
                                       json={"weights": dict(WEIGHTS, w_total_events=val)})
            self.assertEqual(response.status_code, 422)

    def test_registry(self):
        for expected in [127, 0]:
            result = self.client.post("/api/companies/sync", headers=self.admin)
            self.assertEqual(result.json()["created"], expected)
        rows = self.client.get("/api/companies?limit=500").json()["items"]
        self.assertEqual(len(rows), 127)
        self.assertEqual(sum(r["is_top10"] for r in rows), 10)
        self.assertTrue(all(r["inn"].startswith("55") and r["accreditation_status"]=="Действует"
                            for r in rows))

    def test_top_changes_and_badge(self):
        self.conn.execute(storage.companies.insert(), [
            dict(id=i, inn=str(5500000000+i), name=f"Компания {i}",
                 accreditation_status="Действует") for i in range(1, 12)])
        self.conn.exec_driver_sql("CREATE TABLE events(company_id INTEGER, status TEXT, "
                                  "date_start DATE, date_end DATE)")
        self.conn.exec_driver_sql("INSERT INTO events VALUES (?, 'approved', ?, ?)",
                                  [(i, "2024-01-01", "2024-01-01") for i in range(1,11)]*2
                                  + [(11, "2024-01-01", "2024-01-30")])
        for key, expected in [("total_events", False), ("total_days", True)]:
            payload = {"weights": {"w_"+k: int(k == key) for k in DEFAULTS}}
            put = self.client.put("/api/rating/weights", headers=self.admin, json=payload)
            self.assertEqual(put.status_code, 200)
            self.assertEqual(self.client.get("/api/rating/weights", headers=self.admin).json(), payload)
            item = self.client.get("/api/companies?search=Компания%2011").json()["items"][0]
            self.assertEqual(item["is_top10"], expected)
            result = annotate_calendar(self.conn, [dict(company_id=11, status="approved")])
            self.assertEqual(result[0]["is_recommended"], expected)

    def test_jwt_and_player_statistics(self):
        del self.client.app.dependency_overrides[require_admin]
        self.client.app.dependency_overrides[current_user] = database_user
        sql = self.conn.exec_driver_sql
        sql("CREATE TABLE users(id INTEGER, username TEXT, role TEXT)")
        sql("INSERT INTO users VALUES (1,'test','admin'), (2,'other','partner')")
        sql("CREATE TABLE grids(id INTEGER, play_date DATE)")
        sql("INSERT INTO grids VALUES (1, date('now','+6 hours'))")
        sql("CREATE TABLE game_sessions(user_id INTEGER, grid_id INTEGER, status TEXT, solve_time_sec INTEGER)")
        sql("INSERT INTO game_sessions VALUES (1,1,'won',35), (1,1,'won',45), (2,1,'won',10)")
        secret = "test-only" * 5

        def headers(uid):
            token = jwt.encode({"sub": str(uid), "exp": int(time()) + 600}, secret, algorithm="HS256")
            return {"Authorization": "Bearer " + token}

        with patch.dict(os.environ, JWT_SECRET=secret):
            url = "/api/rating/weights"
            self.assertEqual(self.client.get(url).status_code, 401)
            self.assertEqual(self.client.get(url, headers=headers(2)).status_code, 403)
            self.assertEqual(self.client.get(url, headers=headers(1)).status_code, 200)
            result = self.client.get("/api/sudoku/stats", headers=headers(1)).json()
            self.assertEqual(result["wins_count"], 2)
            self.assertEqual(result["current_streak_days"], 1)
            self.assertEqual(result["avg_solve_time_sec"], 40)
