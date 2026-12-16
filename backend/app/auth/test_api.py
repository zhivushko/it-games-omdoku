"""Run from backend with python -m unittest app.auth.test_api (requires httpx)."""
import tempfile
import unittest
from datetime import date
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient

from app.auth.db import database
from app.events.router import nearest, top_organizers
from app.main import app


class ApiTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        folder = tempfile.TemporaryDirectory()
        cls.addClassCleanup(folder.cleanup)
        cls.enterClassContext(patch.dict("os.environ", OMSKODOKU_DB=str(Path(folder.name) / "test.db")))
        cls.client = cls.enterClassContext(TestClient(app))
        for role, password in [("admin", "admin123"), ("moderator", "mod123"), ("partner", "part123")]:
            result = cls.client.post("/api/auth/login", json=dict(username=role, password=password))
            setattr(cls, role, {"Authorization": "Bearer " + result.json()["access_token"]})

    def test_auth(self):
        c = self.client
        self.assertEqual(c.get("/api/users").status_code, 401)
        self.assertEqual(c.get("/api/users", headers=self.moderator).status_code, 403)
        self.assertEqual(c.get("/api/users", headers={"Authorization": "Bearer bad"}).status_code, 401)
        user = dict(username="another", password="secret", role="partner", full_name="Тест")
        self.assertEqual(c.post("/api/users", json=user).status_code, 401)
        self.assertEqual(c.post("/api/users", json=user, headers=self.admin).status_code, 201)
        self.assertEqual(c.post("/api/users", json=user, headers=self.admin).status_code, 409)
        users = c.get("/api/users", headers=self.admin)
        self.assertEqual(users.json()["total"], 4)
        self.assertNotIn("password", users.text)
        self.assertEqual(c.post("/api/auth/login", json=user).status_code, 200)
        user["password"] = "bad"
        self.assertEqual(c.post("/api/auth/login", json=user).status_code, 401)

    def test_nearest(self):
        items = [dict(id=1, date_start="2027-01-01", date_end="2027-01-05"),
                 dict(id=2, date_start="2027-01-07", date_end=None)]
        self.assertEqual(nearest(items, date(2027, 1, 5)), 1)
        self.assertEqual(nearest(items, date(2027, 1, 6)), 2)
        self.assertIsNone(nearest([], date(2027, 1, 6)))

    def test_events(self):
        c = self.client
        path = "/api/events"
        upload = path + "/upload"
        event = dict(title="Форум", date_start="2027-01-02", date_end="2027-01-10",
                     month_label="Январь", organizer="ОмскИТ", target_audience="Студенты")
        with database() as db:
            db.execute("CREATE TABLE companies(id INTEGER PRIMARY KEY,name,region,accreditation_status,rating_score)")
            db.execute("INSERT INTO companies VALUES(1,'ОмскИТ','Омская область','Действует',100)")
            db.executemany("INSERT INTO companies(name,region,accreditation_status,rating_score) VALUES(?,?,?,?)",
                           [(str(i), "Омск", "Действует", i) for i in range(10)] +
                           [("Чужая", "Москва", "Действует", 999), ("Архив", "Омск", "Аннулирована", 999)])
            self.assertEqual(top_organizers(db), {"омскит", *(str(i) for i in range(1, 10))})
        self.assertEqual(c.post(path, headers=self.admin, json=event).status_code, 403)
        self.assertEqual(c.post(upload, headers=self.moderator, json=[event]).status_code, 403)
        self.assertEqual(c.post(upload, headers=self.partner, json=[event, {}]).status_code, 422)
        self.assertEqual(c.post(upload, headers=self.partner, json=[event]).json()["imported_count"], 1)
        csv = "title;date_start;organizer\nВстреча;2027-03-01;Омск"
        response = c.post(upload, headers=self.partner, files={"file": ("file.csv", csv.encode("cp1251"))})
        self.assertEqual(response.json()["imported_count"], 1)
        self.assertEqual(c.get(path).json()["items"], [])
        pending = c.get(path + "/pending", headers=self.moderator).json()
        self.assertEqual(pending["total"], 2)
        key = pending["items"][0]["id"]
        approve = f"{path}/{key}/approve"
        self.assertEqual(c.patch(approve, headers=self.partner).status_code, 403)
        self.assertEqual(c.patch(approve, headers=self.moderator).json()["status"], "approved")
        params = dict(search="ФОРУМ", month_label="январь", organizer="омскит",
                      target_audience="студенты", date_from="2027-01-05", date_to="2027-01-06")
        found = c.get(path, params=params).json()
        self.assertEqual(found["nearest_event_id"], key)
        self.assertTrue(found["items"][0]["is_recommended"])
        self.assertEqual(c.get(path, params={"date_to": "2027-01-01"}).json()["total"], 0)
        created = c.post(path, headers=self.moderator, json=event).json()
        event["title"] = "Конференция"
        edited = c.put(f"{path}/{created['id']}", headers=self.moderator, json=event)
        self.assertEqual(edited.json()["title"], event["title"])

    def test_cards(self):
        path = "/api/sudoku/cards"
        card = dict(title="R", row_cat="Язык", col_cat="Аналитика", it_domain="ИТ", explanation="Тест")
        self.assertEqual(self.client.post(path, headers=self.partner, json=card).status_code, 403)
        result = self.client.post(path, headers=self.moderator, json=card).json()
        self.assertEqual(result["status"], "pending")
        approved = self.client.patch(f"{path}/{result['id']}/approve", headers=self.moderator)
        self.assertEqual(approved.json()["status"], "approved")

    def test_game(self):
        c = self.client
        move = "/api/sudoku/move"
        day = c.get("/api/sudoku/daily").json()
        self.assertEqual(len(day["deck"]), 9)
        self.assertNotIn("row_cat", day["deck"][0])
        with database() as db:
            moves = []
            for card in day["deck"]:
                row = db.execute("SELECT * FROM cards WHERE id=?", (card["id"],)).fetchone()
                moves.append(dict(session_id=day["session_id"], grid_id=day["grid_id"], card_id=card["id"],
                                  cell_row=day["row_cats"].index(row["row_cat"]),
                                  cell_col=day["col_cats"].index(row["col_cat"])))
        first = moves[0]
        self.assertEqual(c.post(move, json=first, headers=self.partner).status_code, 404)
        wrong = dict(first, cell_row=(first["cell_row"] + 1) % 3)
        self.assertFalse(c.post(move, json=wrong).json()["is_correct"])
        self.assertTrue(c.post(move, json=first).json()["is_correct"])
        self.assertFalse(c.post(move, json=first).json()["is_correct"])
        self.assertFalse(c.post(move, json=wrong).json()["is_correct"])
        for action in moves[1:]:
            result = c.post(move, json=action).json()
            self.assertTrue(result["is_correct"])
        self.assertEqual(result["game_status"], "won")
        self.assertEqual(c.post(move, json=first).status_code, 409)
        with database() as db:
            count = db.execute("SELECT moves_count FROM game_sessions WHERE id=?", (day["session_id"],))
            self.assertEqual(count.fetchone()[0], 12)
            db.execute("UPDATE cards SET row_cat='Нет совпадения' WHERE id=?", (first["card_id"],))
        sid = c.get("/api/sudoku/daily").json()["session_id"]
        for action in moves[1:]:
            result = c.post(move, json=dict(action, session_id=sid)).json()
        self.assertEqual(result["game_status"], "deadlock")
