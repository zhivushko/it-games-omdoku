"""Use the shared identity provider when available, otherwise require an explicit JWT secret."""
import os

import jwt
from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import MetaData, Table, inspect, select

from .storage import connection

bearer = HTTPBearer(auto_error=False)


def database_user(credentials: HTTPAuthorizationCredentials | None = Depends(bearer),
                  conn=Depends(connection)):
    if not credentials:
        raise HTTPException(401, "Требуется вход")
    secret = os.getenv("JWT_SECRET") or os.getenv("SECRET_KEY")
    if not secret or not inspect(conn).has_table("users"):
        raise HTTPException(503, "Модуль авторизации ещё не подключён")
    try:
        payload = jwt.decode(credentials.credentials, secret, algorithms=["HS256"],
                             options={"require": ["exp", "sub"]})
    except jwt.InvalidTokenError as exc:
        raise HTTPException(401, "Недействительный токен") from exc
    users = Table("users", MetaData(), autoload_with=conn)
    sub = payload["sub"]
    lookup = users.c.id == int(sub) if sub.isdecimal() else users.c.username == sub
    row = conn.execute(select(users).where(lookup)).mappings().first()
    if not row or not row.get("is_active", True):
        raise HTTPException(401, "Пользователь недоступен")
    return dict(row)


try:
    from app.auth.dependencies import get_current_user as current_user
except ModuleNotFoundError as exc:
    if exc.name != "app.auth.dependencies":
        raise
    current_user = database_user


def require_admin(user=Depends(current_user)):
    role = user.get("role") if isinstance(user, dict) else getattr(user, "role", None)
    if getattr(role, "value", role) != "admin":
        raise HTTPException(403, "Только для администратора")
