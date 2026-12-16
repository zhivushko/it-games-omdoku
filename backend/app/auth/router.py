import os
import secrets
import time
from contextlib import asynccontextmanager
from urllib.parse import urlencode

import httpx
import jwt
from fastapi import APIRouter, Depends, HTTPException, Query, Request
from fastapi.responses import RedirectResponse
from fastapi.security import HTTPBearer

from .db import database

SECRET = os.getenv("JWT_SECRET") or "omdoku-jwt-secret-2026-default-key"
PUBLIC = "id, username, full_name, role"

YANDEX_AUTHORIZE_URL = "https://oauth.yandex.ru/authorize"
YANDEX_TOKEN_URL = "https://oauth.yandex.ru/token"
YANDEX_USERINFO_URL = "https://login.yandex.ru/info"


def init_auth_tables() -> None:
    with database(write=True) as db:
        db.execute(
            """CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                username TEXT UNIQUE NOT NULL,
                password_hash TEXT NOT NULL DEFAULT '',
                role TEXT NOT NULL DEFAULT 'player',
                full_name TEXT NOT NULL DEFAULT ''
            )"""
        )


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


def _frontend_redirect_base() -> str:
    return (os.getenv("FRONTEND_URL") or "/").rstrip("/") or "/"


def _build_frontend_redirect(params: dict[str, str]) -> str:
    base = _frontend_redirect_base()
    sep = "&" if "?" in base else "?"
    target = base if base != "/" else "/"
    return f"{target}{sep}{urlencode(params)}"


@router.get("/auth/yandex/login")
def yandex_oauth_login():
    """Перенаправляет пользователя на страницу авторизации Яндекс ID (OAuth 2.0)."""
    client_id = os.getenv("YANDEX_OAUTH_CLIENT_ID", "").strip()
    redirect_uri = (
        os.getenv("YANDEX_OAUTH_REDIRECT_URI", "").strip()
        or "http://localhost:5173/api/auth/yandex/callback"
    )
    if not client_id:
        raise HTTPException(
            503,
            "Яндекс ID OAuth не настроен: укажите YANDEX_OAUTH_CLIENT_ID и YANDEX_OAUTH_CLIENT_SECRET в .env",
        )

    state_token = jwt.encode(
        {"nonce": secrets.token_urlsafe(16), "exp": int(time.time()) + 600},
        SECRET,
        algorithm="HS256",
    )
    query = urlencode(
        {
            "response_type": "code",
            "client_id": client_id,
            "redirect_uri": redirect_uri,
            "state": state_token,
        }
    )
    return RedirectResponse(f"{YANDEX_AUTHORIZE_URL}?{query}", status_code=302)


@router.get("/auth/yandex/callback")
def yandex_oauth_callback(
    code: str | None = Query(default=None),
    state: str | None = Query(default=None),
    error: str | None = Query(default=None),
):
    """Принимает OAuth-код от Яндекс ID, получает профиль игрока и возвращает JWT на фронтенд."""
    if error or not code:
        return RedirectResponse(_build_frontend_redirect({"auth_error": error or "cancelled"}), status_code=302)

    if state:
        try:
            jwt.decode(state, SECRET, algorithms=["HS256"], options={"require": ["exp", "nonce"]})
        except jwt.InvalidTokenError:
            return RedirectResponse(_build_frontend_redirect({"auth_error": "invalid_state"}), status_code=302)

    client_id = os.getenv("YANDEX_OAUTH_CLIENT_ID", "").strip()
    client_secret = os.getenv("YANDEX_OAUTH_CLIENT_SECRET", "").strip()
    redirect_uri = (
        os.getenv("YANDEX_OAUTH_REDIRECT_URI", "").strip()
        or "http://localhost:5173/api/auth/yandex/callback"
    )
    if not client_id or not client_secret:
        return RedirectResponse(_build_frontend_redirect({"auth_error": "oauth_not_configured"}), status_code=302)

    try:
        with httpx.Client(timeout=15.0) as client:
            token_resp = client.post(
                YANDEX_TOKEN_URL,
                data={
                    "grant_type": "authorization_code",
                    "code": code,
                    "client_id": client_id,
                    "client_secret": client_secret,
                    "redirect_uri": redirect_uri,
                },
            )
            token_resp.raise_for_status()
            ya_token = token_resp.json().get("access_token")
            if not ya_token:
                raise ValueError("Missing access_token from Yandex")

            info_resp = client.get(
                YANDEX_USERINFO_URL,
                params={"format": "json"},
                headers={"Authorization": f"OAuth {ya_token}"},
            )
            info_resp.raise_for_status()
            profile = info_resp.json()
    except Exception:
        return RedirectResponse(_build_frontend_redirect({"auth_error": "yandex_exchange_failed"}), status_code=302)

    email = (profile.get("default_email") or "").strip().lower()
    ya_login = (profile.get("login") or profile.get("id") or "yandex_user").strip()
    username = email or f"{ya_login}@yandex.ru"
    full_name = (
        profile.get("real_name")
        or profile.get("display_name")
        or f"{profile.get('first_name', '')} {profile.get('last_name', '')}".strip()
        or ya_login
    )

    with database(write=True) as db:
        user_row = db.execute(f"SELECT {PUBLIC} FROM users WHERE username=?", (username,)).fetchone()
        if not user_row:
            res = db.execute(
                "INSERT INTO users(username, password_hash, role, full_name) VALUES(?, '', 'player', ?)",
                (username, full_name),
            )
            user_row = db.execute(f"SELECT {PUBLIC} FROM users WHERE id=?", (res.lastrowid,)).fetchone()
        else:
            db.execute("UPDATE users SET full_name=? WHERE id=?", (full_name, user_row["id"]))
            user_row = db.execute(f"SELECT {PUBLIC} FROM users WHERE id=?", (user_row["id"],)).fetchone()
        user = dict(user_row)

    now = int(time.time())
    app_token = jwt.encode(
        {"sub": str(user["id"]), "role": "player", "exp": now + 86400 * 7},
        SECRET,
        algorithm="HS256",
    )
    return RedirectResponse(_build_frontend_redirect({"auth_token": app_token}), status_code=302)


@router.get("/auth/me")
def auth_me(user=Depends(current_user)):
    """Возвращает профиль текущего игрока или гостя."""
    return {"user": user}
