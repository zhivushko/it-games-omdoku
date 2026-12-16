import json
import random
import time

from fastapi import HTTPException


def load_grid_by_id(db, grid_id: int | None = None, exclude_grid_id: int | None = None):
    """Загружает выбранную сетку 3×3 (или случайную другую для бесконечной игры)."""
    if grid_id is not None:
        grid = db.execute("SELECT * FROM grids WHERE id=? AND is_solvable=1", (grid_id,)).fetchone()
    else:
        rows = db.execute("SELECT * FROM grids WHERE is_solvable=1 ORDER BY id ASC").fetchall()
        if not rows:
            raise HTTPException(404, "Сетки 3×3 не найдены")
        candidates = [r for r in rows if r["id"] != exclude_grid_id] or rows
        grid = random.choice(candidates)

    if not grid:
        raise HTTPException(404, "Сетка 3×3 не найдена")

    try:
        rows_cats = json.loads(grid["row_cats_json"])
        cols_cats = json.loads(grid["col_cats_json"])
        ids = json.loads(grid["deck_json"])
        row_facts = json.loads(grid["row_facts_json"]) if "row_facts_json" in grid.keys() and grid["row_facts_json"] else ["", "", ""]
        col_facts = json.loads(grid["col_facts_json"]) if "col_facts_json" in grid.keys() and grid["col_facts_json"] else ["", "", ""]
        ids = [int(x["id"] if isinstance(x, dict) else x) for x in ids]
        cards = {
            r["id"]: r
            for r in db.execute(
                "SELECT * FROM cards WHERE status='approved' AND id IN (?,?,?,?,?,?,?,?,?)",
                ids,
            )
        }
        if len(cards) != 9:
            raise ValueError("Expected 9 approved cards")
    except (ValueError, KeyError, TypeError, OverflowError) as exc:
        raise HTTPException(503, "Неполная сетка или колода") from exc

    return grid, rows_cats, cols_cats, row_facts, col_facts, {i: cards[i] for i in ids}


def evaluate(db, move, rows, cols, row_facts, col_facts, cards):
    card = cards.get(move.card_id)
    if not card:
        raise HTTPException(422, "Карты нет в колоде")

    placed = db.execute(
        """SELECT card_id, cell_row, cell_col FROM session_moves
           WHERE session_id=? AND is_correct=1""",
        (move.session_id,),
    ).fetchall()
    occupied = {(r["cell_row"], r["cell_col"]): r["card_id"] for r in placed}
    cell = (move.cell_row, move.cell_col)
    reason = ""

    if cell in occupied:
        reason = "Ячейка занята. "
    elif move.card_id in occupied.values():
        reason = "Карточка уже использована. "
    elif (card["row_cat"], card["col_cat"]) != (rows[move.cell_row], cols[move.cell_col]):
        reason = "Категории не совпадают. "
    else:
        occupied[cell] = move.card_id

    completed_facts: list[dict] = []
    if not reason:
        row_count = sum(1 for (r, _c) in occupied if r == move.cell_row)
        col_count = sum(1 for (_r, c) in occupied if c == move.cell_col)
        if row_count == 3:
            fact_text = row_facts[move.cell_row] if move.cell_row < len(row_facts) else ""
            completed_facts.append(
                {
                    "type": "row",
                    "index": move.cell_row,
                    "title": f"Строка закрыта: {rows[move.cell_row]}",
                    "fact": fact_text,
                }
            )
        if col_count == 3:
            fact_text = col_facts[move.cell_col] if move.cell_col < len(col_facts) else ""
            completed_facts.append(
                {
                    "type": "col",
                    "index": move.cell_col,
                    "title": f"Столбец закрыт: {cols[move.cell_col]}",
                    "fact": fact_text,
                }
            )

    free = {(r, c) for i, r in enumerate(rows) for j, c in enumerate(cols) if (i, j) not in occupied}
    status = "in_progress"
    if not free:
        status = "won"
    elif not any(
        (c["row_cat"], c["col_cat"]) in free
        for key, c in cards.items()
        if key not in occupied.values()
    ):
        status = "deadlock"

    db.execute(
        """INSERT INTO session_moves(session_id, card_id, cell_row, cell_col, is_correct)
           VALUES(?, ?, ?, ?, ?)""",
        (move.session_id, move.card_id, *cell, not reason),
    )

    if status in ("won", "deadlock"):
        row = db.execute("SELECT started_at FROM game_sessions WHERE id=?", (move.session_id,)).fetchone()
        started = row["started_at"] if row and row["started_at"] else None
        elapsed = max(1, int(time.time()) - int(started)) if started else 0
        db.execute(
            "UPDATE game_sessions SET moves_count=moves_count+1, status=?, solve_time_sec=? WHERE id=?",
            (status, elapsed, move.session_id),
        )
    else:
        db.execute(
            "UPDATE game_sessions SET moves_count=moves_count+1, status=? WHERE id=?",
            (status, move.session_id),
        )

    return {
        "is_correct": not reason,
        "explanation": reason + (card["explanation"] or ""),
        "game_status": status,
        "it_domain": card["it_domain"],
        "completed_facts": completed_facts,
    }
