import json
import random
from collections import Counter

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from app.auth.db import database

router = APIRouter(prefix="/api/games", tags=["games"])


class WordleGuessRequest(BaseModel):
    guess: str = Field(..., min_length=5, max_length=5)
    attempt: int = Field(default=1, ge=1, le=6)


class SituationCheckRequest(BaseModel):
    answers: dict[str, str]


@router.get("/wordle")
def list_wordle_puzzles():
    """Возвращает 5 вариантов для режима Wordle («ИТ-слово»)."""
    with database() as db:
        rows = db.execute("SELECT id, word, hint FROM wordle_puzzles ORDER BY id ASC").fetchall()
    return {
        "items": [
            {"id": r["id"], "word_length": len(r["word"]), "hint": r["hint"]}
            for r in rows
        ],
        "total": len(rows),
    }


@router.post("/wordle/{puzzle_id}/check")
def check_wordle_guess(puzzle_id: int, body: WordleGuessRequest):
    """Проверяет попытку в русском Wordle (correct / present / absent)."""
    with database() as db:
        row = db.execute("SELECT * FROM wordle_puzzles WHERE id=?", (puzzle_id,)).fetchone()
    if not row:
        raise HTTPException(404, "Слово не найдено")

    target = row["word"].strip().upper().replace("Ё", "Е")
    guess = body.guess.strip().upper().replace("Ё", "Е")
    if len(guess) != len(target):
        raise HTTPException(422, f"Введите слово из {len(target)} букв")

    statuses = ["absent"] * len(target)
    remaining = Counter(target)

    for i, ch in enumerate(guess):
        if ch == target[i]:
            statuses[i] = "correct"
            remaining[ch] -= 1

    for i, ch in enumerate(guess):
        if statuses[i] == "absent" and remaining[ch] > 0:
            statuses[i] = "present"
            remaining[ch] -= 1

    is_win = guess == target
    reveal = is_win or body.attempt >= 6
    resp = {
        "guess": guess,
        "statuses": statuses,
        "is_win": is_win,
        "is_finished": reveal,
    }
    if reveal:
        resp["word"] = row["word"]
        resp["explanation"] = row["explanation"]
        resp["omsk_fact"] = row["omsk_fact"]
    return resp


@router.get("/situations")
def list_situations():
    """Возвращает 5 ИТ-ситуаций с перемешанной колодой карточек."""
    with database() as db:
        rows = db.execute("SELECT * FROM situation_cases ORDER BY id ASC").fetchall()
    items = []
    for r in rows:
        cards = json.loads(r["cards_json"])
        random.shuffle(cards)
        items.append(
            {
                "id": r["id"],
                "title": r["title"],
                "context": r["context"],
                "slots": json.loads(r["slots_json"]),
                "cards": cards,
            }
        )
    return {"items": items, "total": len(items)}


@router.post("/situations/{case_id}/check")
def check_situation(case_id: int, body: SituationCheckRequest):
    """Проверяет расстановку карточек по слотам в ситуации."""
    with database() as db:
        row = db.execute("SELECT * FROM situation_cases WHERE id=?", (case_id,)).fetchone()
    if not row:
        raise HTTPException(404, "Ситуация не найдена")

    solution: dict[str, str] = json.loads(row["solution_json"])
    cards_by_id = {c["id"]: c["text"] for c in json.loads(row["cards_json"])}

    slot_results: dict[str, dict] = {}
    correct_count = 0
    for slot_id, expected_card_id in solution.items():
        chosen_id = body.answers.get(slot_id)
        is_ok = chosen_id == expected_card_id
        if is_ok:
            correct_count += 1
        slot_results[slot_id] = {
            "is_correct": is_ok,
            "chosen_card_id": chosen_id,
            "expected_card_id": expected_card_id,
            "expected_text": cards_by_id.get(expected_card_id, ""),
        }

    total = len(solution)
    return {
        "score": correct_count,
        "total": total,
        "is_all_correct": correct_count == total,
        "slot_results": slot_results,
        "explanation": row["explanation"],
    }
