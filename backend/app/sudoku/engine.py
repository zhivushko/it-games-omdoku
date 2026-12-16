import json
import random
import time

from fastapi import HTTPException

from app.auth.db import omsk_today


def demo_grid(db, today):
    """Use only on an empty installation without the project's grid seeder."""
    rows = ["Язык", "База данных", "Фреймворк"]
    cols = ["Веб", "Анализ данных", "Мобильные приложения"]
    examples = [
        ("JavaScript", "JavaScript выполняет сценарии на веб-страницах."),
        ("R", "На языке R проводят статистический анализ."),
        ("Kotlin", "На Kotlin разрабатывают приложения для Android."),
        ("PostgreSQL", "PostgreSQL хранит данные веб-сервисов."),
        ("ClickHouse", "ClickHouse выполняет аналитические запросы по столбцам."),
        ("SQLite", "SQLite хранит локальные данные мобильных приложений."),
        ("Django", "Django помогает создавать веб-приложения на Python."),
        ("Apache Spark", "Spark распределяет обработку больших наборов данных."),
        ("Flutter", "Flutter позволяет создавать интерфейсы для Android и iOS."),
    ]
    deck = []
    for i, (title, explanation) in enumerate(examples):
        domain = cols[i % 3]
        card = db.execute("""INSERT INTO cards
            (title,row_cat,col_cat,it_domain,explanation,source_url,status)
            VALUES(?,?,?,?,?,'','approved')""", (title, rows[i // 3], domain, domain, explanation))
        deck.append(card.lastrowid)
    random.shuffle(deck)
    db.execute("""INSERT INTO grids(play_date,row_cats_json,col_cats_json,deck_json,is_solvable)
                  VALUES(?,?,?,?,1)""", (today, json.dumps(rows), json.dumps(cols), json.dumps(deck)))


def active_grid(db):
    today = omsk_today().isoformat()
    if not db.execute("SELECT 1 FROM grids").fetchone():
        demo_grid(db, today)
    grid = db.execute("""SELECT * FROM grids WHERE play_date<=?
                         ORDER BY play_date DESC, id DESC LIMIT 1""", (today,)).fetchone()
    if not grid:
        raise HTTPException(404, "Нет активной сетки")
    try:
        rows, cols, ids = (json.loads(grid[key]) for key in
                           ("row_cats_json", "col_cats_json", "deck_json"))
        if not all(isinstance(axis, list) and len(axis) == 3 and
                   all(isinstance(c, str) and c for c in axis) for axis in (rows, cols)):
            raise ValueError
        if not isinstance(ids, list) or len(ids) != 9:
            raise ValueError
        ids = [int(x["id"] if isinstance(x, dict) else x) for x in ids]
        cards = {r["id"]: r for r in db.execute(
            "SELECT * FROM cards WHERE status='approved' AND id IN (?,?,?,?,?,?,?,?,?)", ids)}
        if len(cards) != 9:
            raise ValueError
    except (ValueError, KeyError, TypeError, OverflowError):
        raise HTTPException(503, "Неполная сетка или колода дня")
    return grid, rows, cols, {i: cards[i] for i in ids}


def evaluate(db, move, rows, cols, cards):
    card = cards.get(move.card_id)
    if not card:
        raise HTTPException(422, "Карты нет в колоде")
    placed = db.execute("""SELECT card_id,cell_row,cell_col FROM session_moves
                           WHERE session_id=? AND is_correct=1""", (move.session_id,))
    occupied = {(r["cell_row"], r["cell_col"]): r["card_id"] for r in placed}
    cell = move.cell_row, move.cell_col
    reason = ""
    if cell in occupied:
        reason = "Ячейка занята. "
    elif move.card_id in occupied.values():
        reason = "Карточка уже использована. "
    elif (card["row_cat"], card["col_cat"]) != (rows[move.cell_row], cols[move.cell_col]):
        reason = "Категории не совпадают. "
    else:
        occupied[cell] = move.card_id

    # Incorrect attempts are recorded but do not consume cards or cells.
    free = {(r, c) for i, r in enumerate(rows) for j, c in enumerate(cols)
            if (i, j) not in occupied}
    status = "in_progress"
    if not free:
        status = "won"
    elif not any((c["row_cat"], c["col_cat"]) in free for key, c in cards.items()
                 if key not in occupied.values()):
        status = "deadlock"

    db.execute("""INSERT INTO session_moves(session_id,card_id,cell_row,cell_col,is_correct)
                  VALUES(?,?,?,?,?)""", (move.session_id, move.card_id, *cell, not reason))
    if status in ("won", "deadlock"):
        row = db.execute("SELECT started_at FROM game_sessions WHERE id=?", (move.session_id,)).fetchone()
        started = row["started_at"] if row and row["started_at"] else None
        elapsed = max(1, int(time.time()) - int(started)) if started else 0
        db.execute(
            "UPDATE game_sessions SET moves_count=moves_count+1, status=?, solve_time_sec=? WHERE id=?",
            (status, elapsed, move.session_id),
        )
    else:
        db.execute("UPDATE game_sessions SET moves_count=moves_count+1, status=? WHERE id=?",
                   (status, move.session_id))
    return {"is_correct": not reason, "explanation": reason + (card["explanation"] or ""),
            "game_status": status, "it_domain": card["it_domain"]}
