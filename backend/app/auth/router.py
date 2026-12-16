import hashlib
import hmac
import os
import secrets
import sqlite3
import time
from contextlib import asynccontextmanager
from typing import Annotated, Literal

import jwt
from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.security import HTTPBearer
from pydantic import BaseModel, SecretStr, StringConstraints

from .db import database

SECRET = os.getenv("JWT_SECRET") or secrets.token_hex(32)
Text = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1)]
PUBLIC = "id, username, full_name, role"


class Credentials(BaseModel):
    username: Text
    password: Annotated[SecretStr, StringConstraints(min_length=1, max_length=1024)]


class NewUser(Credentials):
    full_name: Text
    role: Literal["guest", "partner", "moderator", "admin"]


def password_hash(password, salt=None):
    salt = salt or secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), salt.encode(), 600_000)
    return f"pbkdf2_sha256$600000${salt}${digest.hex()}"


def seed_users():
    with database(write=True) as db:
        db.execute("""CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY, username TEXT UNIQUE NOT NULL,
            password_hash TEXT NOT NULL, role TEXT NOT NULL, full_name TEXT NOT NULL)""")
        for role, password, name in [
            ("admin", "admin123", "Администратор"),
            ("moderator", "mod123", "Модератор"),
            ("partner", "part123", "Партнёр"),
        ]:
            if not db.execute("SELECT 1 FROM users WHERE username=?", (role,)).fetchone():
                db.execute("INSERT INTO users(username,password_hash,role,full_name) VALUES(?,?,?,?)",
                           (role, password_hash(password), role, name))


@asynccontextmanager
async def lifespan(app):
    seed_users()
    yield


router = APIRouter(prefix="/api", tags=["auth"], lifespan=lifespan)


def unauthorized():
    return HTTPException(401, "Неверные данные авторизации", headers={"WWW-Authenticate": "Bearer"})


def current_user(request: Request, bearer=Depends(HTTPBearer(auto_error=False))):
    if "authorization" not in request.headers:
        return {"id": None, "role": "guest"}
    if not bearer:
        raise unauthorized()
    try:
        claims = jwt.decode(bearer.credentials, SECRET, algorithms=["HS256"],
                            options={"require": ["exp", "sub"]})
        uid = int(claims["sub"])
    except (jwt.InvalidTokenError, ValueError, TypeError):
        raise unauthorized()
    with database() as db:
        user = db.execute(f"SELECT {PUBLIC} FROM users WHERE id=?", (uid,)).fetchone()
    if not user:
        raise unauthorized()
    return dict(user)


def require_role(*roles):
    def check(user=Depends(current_user)):
        if user["role"] not in roles:
            if user["id"] is None:
                raise unauthorized()
            raise HTTPException(403, "Недостаточно прав")
        return user
    return check


admin = Depends(require_role("admin"))


@router.post("/auth/login")
def login(body: Credentials):
    with database() as db:
        row = db.execute(f"SELECT {PUBLIC}, password_hash FROM users WHERE username=?",
                         (body.username,)).fetchone()
    user = dict(row) if row else {}
    stored = user.pop("password_hash", "")
    salt = stored.split("$")[2] if stored.count("$") == 3 else None
    if not hmac.compare_digest(stored, password_hash(body.password.get_secret_value(), salt)):
        raise unauthorized()
    token = jwt.encode({"sub": str(user["id"]), "role": user["role"],
                        "exp": int(time.time()) + 86400}, SECRET, algorithm="HS256")
    return {"access_token": token, "token_type": "bearer", "user": user}


@router.get("/users")
def list_users(user=admin):
    with database() as db:
        items = [dict(r) for r in db.execute(f"SELECT {PUBLIC} FROM users ORDER BY id")]
    return {"items": items, "total": len(items)}


@router.post("/users", status_code=201)
def create_user(body: NewUser, user=admin):
    hashed = password_hash(body.password.get_secret_value())
    with database(write=True) as db:
        try:
            result = db.execute("INSERT INTO users(username,password_hash,role,full_name) VALUES(?,?,?,?)",
                                (body.username, hashed, body.role, body.full_name))
        except sqlite3.IntegrityError:
            raise HTTPException(409, "Логин уже занят")
    return {"id": result.lastrowid, **body.model_dump(exclude={"password"})}
