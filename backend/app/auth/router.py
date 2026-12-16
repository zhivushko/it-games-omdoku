import hashlib
import hmac
import os
import secrets
import time
from contextlib import asynccontextmanager
from typing import Annotated

import jwt
from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.security import HTTPBearer
from pydantic import BaseModel, StringConstraints

from .db import database
from .mail_mcp import send_login_code

SECRET = os.getenv("JWT_SECRET") or "omdoku-jwt-secret-2026-default-key"
Text = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1)]
PUBLIC = "id, username, full_name, role"


def password_hash(password: str, salt: str | None = None) -> str:
    salt = salt or secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), salt.encode(), 600_000)
    return f"pbkdf2_sha256$600000${salt}${digest.hex()}"


def init_auth_tables() -> None:
    with database(write=True) as db:
        db.execute("""CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT UNIQUE NOT NULL,
            password_hash TEXT NOT NULL,
            role TEXT NOT NULL DEFAULT 'player',
            full_name TEXT NOT NULL DEFAULT '')""")
        db.execute("""CREATE TABLE IF NOT EXISTS email_auth_codes (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            email TEXT NOT NULL,
            code_hash TEXT NOT NULL,
            full_name TEXT NOT NULL DEFAULT '',
            expires_at INTEGER NOT NULL,
            used INTEGER NOT NULL DEFAULT 0,
            attempts INTEGER NOT NULL DEFAULT 0)""")


@asynccontextmanager
async def lifespan(_: object):
    init_auth_tables()
    yield


router = APIRouter(prefix="/api", tags=["auth"], lifespan=lifespan)


def unauthorized() -> HTTPException:
    return HTTPException(401, "Неверные данные авторизации", headers={"WWW-Authenticate": "Bearer"})


def current_user(request: Request, bearer=Depends(HTTPBearer(auto_error=False))):
    if "authorization" not in request.headers:
        return {"id": None, "role": "guest"}
    if not bearer:
        raise unauthorized()
    try:
        claims = jwt.decode(
            bearer.credentials,
            SECRET,
            algorithms=["HS256"],
            options={"require": ["exp", "sub"]},
        )
        uid = int(claims["sub"])
    except (jwt.InvalidTokenError, ValueError, TypeError):
        raise unauthorized()
    with database() as db:
        user = db.execute(f"SELECT {PUBLIC} FROM users WHERE id=?", (uid,)).fetchone()
    if not user:
        raise unauthorized()
    return dict(user)


class EmailCodeRequest(BaseModel):
    email: Text
    full_name: str = ""


class EmailCodeVerify(BaseModel):
    email: Text
    code: Annotated[str, StringConstraints(strip_whitespace=True, min_length=6, max_length=6)]


def _normalize_email(email: str) -> str:
    cleaned = email.strip().lower()
    if "@" not in cleaned or "." not in cleaned.split("@", 1)[1]:
        raise HTTPException(422, "Некорректный адрес электронной почты")
    return cleaned


def _otp_hash(email: str, code: str) -> str:
    return hmac.new(SECRET.encode(), f"{email}:{code}".encode(), hashlib.sha256).hexdigest()


@router.post("/auth/email/request-code")
def request_email_code(body: EmailCodeRequest):
    """Генерирует 6-значный код и отправляет его на почту игрока."""
    email = _normalize_email(body.email)
    code = f"{secrets.randbelow(900000) + 100000}"
    expires_at = int(time.time()) + 600
    full_name = body.full_name.strip()

    with database(write=True) as db:
        db.execute("DELETE FROM email_auth_codes WHERE email=? AND used=0", (email,))
        db.execute(
            """INSERT INTO email_auth_codes(email, code_hash, full_name, expires_at, used, attempts)
               VALUES(?, ?, ?, ?, 0, 0)""",
            (email, _otp_hash(email, code), full_name, expires_at),
        )

    try:
        delivery_info = send_login_code(email, code)
    except Exception as exc:
        raise HTTPException(502, f"Не удалось отправить письмо: {exc}") from exc

    response: dict = {
        "status": "sent",
        "email": email,
        "expires_in_sec": 600,
        "delivery": delivery_info["delivery"],
    }
    if "dev_code" in delivery_info:
        response["dev_code"] = delivery_info["dev_code"]
    if "reason" in delivery_info:
        response["reason"] = delivery_info["reason"]
    return response


@router.post("/auth/email/verify-code")
def verify_email_code(body: EmailCodeVerify):
    """Проверяет 6-значный код, создаёт или находит аккаунт игрока и выдаёт JWT."""
    email = _normalize_email(body.email)
    now = int(time.time())
    expected_hash = _otp_hash(email, body.code)

    with database(write=True) as db:
        row = db.execute(
            """SELECT id, code_hash, full_name, expires_at, used, attempts
               FROM email_auth_codes
               WHERE email=? AND used=0
               ORDER BY id DESC LIMIT 1""",
            (email,),
        ).fetchone()
        if not row:
            raise HTTPException(400, "Код не запрашивался или уже использован")
        if row["expires_at"] < now:
            raise HTTPException(400, "Срок действия кода истёк")
        if row["attempts"] >= 5:
            raise HTTPException(429, "Превышено число попыток ввода кода")
        if not hmac.compare_digest(row["code_hash"], expected_hash):
            db.execute("UPDATE email_auth_codes SET attempts = attempts + 1 WHERE id=?", (row["id"],))
            raise HTTPException(401, "Неверный код подтверждения")

        db.execute("UPDATE email_auth_codes SET used=1 WHERE id=?", (row["id"],))
        user_row = db.execute(f"SELECT {PUBLIC} FROM users WHERE username=?", (email,)).fetchone()
        if not user_row:
            display_name = row["full_name"] or email.split("@", 1)[0]
            res = db.execute(
                "INSERT INTO users(username, password_hash, role, full_name) VALUES(?,?,?,?)",
                (email, password_hash(secrets.token_hex(16)), "player", display_name),
            )
            user_row = db.execute(f"SELECT {PUBLIC} FROM users WHERE id=?", (res.lastrowid,)).fetchone()
        user = dict(user_row)

    token = jwt.encode(
        {"sub": str(user["id"]), "role": user["role"], "exp": now + 86400},
        SECRET,
        algorithm="HS256",
    )
    return {"access_token": token, "token_type": "bearer", "user": user}


@router.get("/auth/me")
def auth_me(user=Depends(current_user)):
    """Возвращает профиль текущего игрока или гостя."""
    return {"user": user}
