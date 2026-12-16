import unittest
from datetime import date

from sqlalchemy import MetaData, Table, create_engine, select
from sqlalchemy.orm import Session, registry

from .stats import player_stats, recalculate_user_stats, user_stats


class StatsTests(unittest.TestCase):
    today = date(2026, 12, 16)

    def setUp(self):
        engine = create_engine("sqlite://")
        self.addCleanup(engine.dispose)
        self.conn = engine.connect()
        self.addCleanup(self.conn.close)
        sql = self.conn.exec_driver_sql
        sql("CREATE TABLE grids(id INTEGER PRIMARY KEY, play_date DATE)")
        sql("CREATE TABLE game_sessions(id INTEGER PRIMARY KEY, user_id INTEGER, "
            "grid_id INTEGER, status TEXT, solve_time_sec INTEGER)")
        sql("CREATE TABLE session_moves(id INTEGER PRIMARY KEY, session_id INTEGER, is_correct BOOLEAN)")
        sql("INSERT INTO grids VALUES (1,'2026-12-15'), (2,'2026-12-16')")
        sql("INSERT INTO game_sessions VALUES (1,1,1,'won',60),(2,1,2,'won',61),"
            "(3,1,2,'deadlock',5),(4,2,2,'won',20),(5,1,2,'in_progress',NULL)")
        sql("INSERT INTO session_moves VALUES (1,1,1),(2,1,1),(3,2,1),(4,2,0),(5,4,1)")
        self.conn.commit()

    def test_scoring_and_idempotent_storage(self):
        for _ in range(2):
            stats = recalculate_user_stats(self.conn, 1, self.today)
            self.assertEqual(stats, dict(games_played=4, wins_count=2, avg_solve_time_sec=60.5,
                                         best_solve_time_sec=60, current_streak_days=2,
                                         intellect_rating=1060))
        saved = self.conn.execute(select(user_stats)).mappings().one()
        self.assertEqual(dict(saved), dict(user_id=1, **stats))
        self.assertEqual(player_stats(self.conn, 2, self.today)["intellect_rating"], 1035)
        self.assertEqual(player_stats(self.conn, 3, self.today)["intellect_rating"], 1000)
        self.assertEqual(player_stats(self.conn, 1, date(2026,12,18))["current_streak_days"], 0)

    def test_orm_win_and_rollback(self):
        class Game:
            pass

        mapper = registry()
        self.addCleanup(mapper.dispose)
        mapper.map_imperatively(Game, Table("game_sessions", MetaData(), autoload_with=self.conn))
        user_stats.create(self.conn)
        self.conn.commit()
        with Session(self.conn) as db:
            game = db.get(Game, 5)
            game.status = "won"
            game.solve_time_sec = 45
            db.flush()
            saved = db.execute(select(user_stats)).mappings().one()
            self.assertEqual(saved["wins_count"], 3)
            self.assertEqual(saved["intellect_rating"], 1090)
            db.rollback()
        self.assertIsNone(self.conn.execute(select(user_stats)).first())
