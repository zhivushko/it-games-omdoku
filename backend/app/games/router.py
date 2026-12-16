import json
import random
import time
from collections import Counter

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from app.auth.db import database
from app.auth.router import current_user
from app.games.wordle_dict import is_valid_russian_word

router = APIRouter(prefix="/api", tags=["games"])


class WordleGuessRequest(BaseModel):
    guess: str = Field(..., min_length=5, max_length=5)
    attempt: int = Field(default=1, ge=1, le=6)
    solve_time_sec: int = Field(default=0, ge=0)


class SituationCheckRequest(BaseModel):
    answers: dict[str, str]
    solve_time_sec: int = Field(default=0, ge=0)


class QuizCompleteRequest(BaseModel):
    profession_id: str = Field(..., min_length=1, max_length=64)
    profession_name: str = Field(..., min_length=1, max_length=120)
    top_score: int = Field(default=0, ge=0)
    solve_time_sec: int = Field(default=0, ge=0)


def _record_activity(user: dict, game_type: str, is_win: bool, score: int, meta: dict) -> None:
    """Записывает результат игры в game_activity только для авторизованных игроков."""
    user_id = user.get("id") if isinstance(user, dict) else getattr(user, "id", None)
    if user_id is None:
        return
    with database(write=True) as db:
        db.execute(
            """INSERT INTO game_activity(user_id, game_type, is_win, score, meta_json, created_at)
               VALUES(?, ?, ?, ?, ?, ?)""",
            (user_id, game_type, 1 if is_win else 0, score, json.dumps(meta, ensure_ascii=False), int(time.time())),
        )


@router.get("/games/wordle")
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


@router.post("/games/wordle/{puzzle_id}/check")
def check_wordle_guess(puzzle_id: int, body: WordleGuessRequest, user=Depends(current_user)):
    """Проверяет попытку в русском Wordle и записывает итог в статистику аккаунта."""
    with database() as db:
        row = db.execute("SELECT * FROM wordle_puzzles WHERE id=?", (puzzle_id,)).fetchone()
    if not row:
        raise HTTPException(404, "Слово не найдено")

    target = row["word"].strip().upper().replace("Ё", "Е")
    guess = body.guess.strip().upper().replace("Ё", "Е")
    if len(guess) != len(target):
        raise HTTPException(422, f"Введите слово из {len(target)} букв")
    if guess != target and not is_valid_russian_word(guess):
        raise HTTPException(422, f"Слово «{guess}» не найдено в словаре. Введите существующее русское слово из 5 букв.")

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
    if reveal:
        bonus = (7 - body.attempt) * 5 if is_win else 0
        _record_activity(
            user,
            "wordle",
            is_win=is_win,
            score=bonus,
            meta={"puzzle_id": puzzle_id, "attempts": body.attempt, "solve_time_sec": body.solve_time_sec},
        )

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


@router.get("/games/situations")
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


@router.post("/games/situations/{case_id}/check")
def check_situation(case_id: int, body: SituationCheckRequest, user=Depends(current_user)):
    """Проверяет расстановку карточек по слотам и записывает результат в статистику аккаунта."""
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
    is_all_correct = correct_count == total
    _record_activity(
        user,
        "situations",
        is_win=is_all_correct,
        score=correct_count,
        meta={"case_id": case_id, "total": total, "solve_time_sec": body.solve_time_sec},
    )

    return {
        "score": correct_count,
        "total": total,
        "is_all_correct": is_all_correct,
        "slot_results": slot_results,
        "explanation": row["explanation"],
    }


@router.post("/games/quiz/complete")
def complete_quiz(body: QuizCompleteRequest, user=Depends(current_user)):
    """Сохраняет результат профориентационного теста в профиль игрока."""
    _record_activity(
        user,
        "quiz",
        is_win=True,
        score=body.top_score,
        meta={
            "profession_id": body.profession_id,
            "profession_name": body.profession_name,
            "solve_time_sec": body.solve_time_sec,
        },
    )
    return {"status": "ok", "saved": user.get("id") is not None}


@router.get("/profile/stats")
def get_profile_stats(user=Depends(current_user)):
    """Единая статистика и рейтинг интеллекта по всем 4 игровым режимам."""
    user_id = user.get("id") if isinstance(user, dict) else getattr(user, "id", None)
    if user_id is None:
        return {
            "is_authenticated": False,
            "games_played": 0,
            "wins_count": 0,
            "win_rate_pct": 0.0,
            "accuracy_pct": 0.0,
            "avg_solve_time_sec": 0.0,
            "best_solve_time_sec": None,
            "intellect_rating": 1000,
            "current_streak_days": 0,
            "by_game": {
                "sudoku": {"played": 0, "wins": 0},
                "wordle": {"played": 0, "wins": 0},
                "situations": {"played": 0, "wins": 0},
                "quiz": {"completed": 0, "recommended_profession": None},
            },
        }

    with database() as db:
        s_rows = db.execute(
            "SELECT id, status, solve_time_sec FROM game_sessions WHERE user_id = ?",
            (user_id,),
        ).fetchall()
        move_row = db.execute(
            """SELECT COUNT(*) AS total_moves,
                      COALESCE(SUM(CASE WHEN is_correct=1 THEN 1 ELSE 0 END), 0) AS correct_moves
               FROM session_moves sm
               JOIN game_sessions gs ON gs.id = sm.session_id
               WHERE gs.user_id = ?""",
            (user_id,),
        ).fetchone()
        act_rows = db.execute(
            "SELECT game_type, is_win, score, meta_json FROM game_activity WHERE user_id = ? ORDER BY id ASC",
            (user_id,),
        ).fetchall()

    sudoku_played = len(s_rows)
    sudoku_win_times = [r["solve_time_sec"] for r in s_rows if r["status"] == "won"]
    sudoku_wins = len(sudoku_win_times)
    all_times: list[int] = [int(t) for t in sudoku_win_times if t is not None and t > 0]
    sudoku_speed_bonus = sum(max(0, 15 - (t // 15)) for t in all_times)

    total_checks = int(move_row["total_moves"] or 0) if move_row else 0
    correct_checks = int(move_row["correct_moves"] or 0) if move_row else 0

    wordle_played = wordle_wins = wordle_bonus = 0
    sit_played = sit_wins = sit_bonus = 0
    quiz_completed = 0
    recommended_profession = None

    for row in act_rows:
        gtype = row["game_type"]
        won = bool(row["is_win"])
        sc = int(row["score"] or 0)
        try:
            meta = json.loads(row["meta_json"] or "{}")
        except ValueError:
            meta = {}
        t_sec = int(meta.get("solve_time_sec") or 0)
        if t_sec > 0 and (won or gtype == "quiz"):
            all_times.append(t_sec)

        if gtype == "wordle":
            wordle_played += 1
            attempts = max(1, int(meta.get("attempts") or 1))
            total_checks += attempts
            if won:
                wordle_wins += 1
                wordle_bonus += sc
                correct_checks += 1
        elif gtype == "situations":
            sit_played += 1
            total_slots = max(1, int(meta.get("total") or 4))
            total_checks += total_slots
            correct_checks += sc
            if won:
                sit_wins += 1
            sit_bonus += sc * 5
        elif gtype == "quiz":
            quiz_completed += 1
            if meta.get("profession_name"):
                recommended_profession = meta["profession_name"]

    avg_time = round(sum(all_times) / len(all_times), 2) if all_times else 0.0
    best_time = min(all_times, default=None)
    accuracy_pct = round((correct_checks / total_checks) * 100, 1) if total_checks > 0 else 0.0

    total_played = sudoku_played + wordle_played + sit_played + quiz_completed
    total_wins = sudoku_wins + wordle_wins + sit_wins + quiz_completed
    win_rate_pct = round((total_wins / total_played) * 100, 1) if total_played > 0 else 0.0

    intellect_rating = (
        1000
        + sudoku_wins * 25
        + sudoku_speed_bonus
        + wordle_wins * 20
        + wordle_bonus
        + sit_wins * 25
        + sit_bonus
        + min(quiz_completed, 3) * 15
    )

    return {
        "is_authenticated": True,
        "games_played": total_played,
        "wins_count": total_wins,
        "win_rate_pct": win_rate_pct,
        "accuracy_pct": accuracy_pct,
        "avg_solve_time_sec": avg_time,
        "best_solve_time_sec": best_time,
        "intellect_rating": intellect_rating,
        "current_streak_days": 1 if total_wins > 0 else 0,
        "by_game": {
            "sudoku": {"played": sudoku_played, "wins": sudoku_wins},
            "wordle": {"played": wordle_played, "wins": wordle_wins},
            "situations": {"played": sit_played, "wins": sit_wins},
            "quiz": {"completed": quiz_completed, "recommended_profession": recommended_profession},
        },
    }


@router.get("/opportunities")
def list_opportunities():
    """Возвращает 5 возможностей (вакансии, стажировки, практики) из БД."""
    with database() as db:
        rows = db.execute("SELECT * FROM opportunities ORDER BY id ASC").fetchall()
    return {
        "items": [
            {
                "id": r["id"],
                "title": r["title"],
                "company": r["company"],
                "kind": r["kind"],
                "direction": r["direction"],
                "work_format": r["work_format"],
                "stack": json.loads(r["stack_json"] or "[]"),
                "description": r["description"],
                "min_rating": r["min_rating"],
            }
            for r in rows
        ],
        "total": len(rows),
    }
