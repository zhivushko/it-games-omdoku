import base64
import json
import logging
import os
import smtplib
from email.message import EmailMessage
from typing import Any, Optional

import httpx

logger = logging.getLogger("omskodoku.mail_mcp")

DEFAULT_MCP_URL = "https://mcp.360.yandex.net/v1/mail/mcp"
PLACEHOLDER_TOKEN = "<OAuth_токен>"


def _parse_mcp_response(resp: httpx.Response) -> dict[str, Any]:
    """Разбирает ответ MCP (application/json или text/event-stream)."""
    content_type = resp.headers.get("content-type", "")
    if "text/event-stream" in content_type:
        for line in resp.text.splitlines():
            if line.startswith("data:"):
                payload = line[5:].strip()
                if payload:
                    return json.loads(payload)
        return {}
    return resp.json()


def _pick_send_tool(tools: list[dict[str, Any]]) -> Optional[dict[str, Any]]:
    """Находит инструмент отправки письма в списке инструментов MCP."""
    preferred = os.getenv("YANDEX_MAIL_MCP_TOOL", "").strip()
    if preferred:
        for tool in tools:
            if tool.get("name") == preferred:
                return tool

    for tool in tools:
        name = (tool.get("name") or "").lower()
        if "send" in name and ("mail" in name or "email" in name or "message" in name):
            return tool
    for tool in tools:
        name = (tool.get("name") or "").lower()
        if "send" in name:
            return tool
    return None


def _build_tool_arguments(tool: dict[str, Any], to_email: str, subject: str, body: str) -> dict[str, Any]:
    """Сопоставляет параметры (to/recipient/subject/body/text) со схемой инструмента MCP."""
    props = (tool.get("inputSchema") or {}).get("properties") or {}
    args: dict[str, Any] = {}

    if "to" in props:
        schema_type = props["to"].get("type")
        args["to"] = [to_email] if schema_type == "array" else to_email
    elif "recipient" in props:
        args["recipient"] = to_email
    elif "recipients" in props:
        args["recipients"] = [to_email]
    elif "email" in props:
        args["email"] = to_email
    else:
        args["to"] = to_email

    args["subject"] = subject

    if "body" in props:
        args["body"] = body
    elif "text" in props:
        args["text"] = body
    elif "content" in props:
        args["content"] = body
    elif "message" in props:
        args["message"] = body
    else:
        args["body"] = body

    return args


def _send_via_yandex_smtp(
    from_email: str,
    to_email: str,
    subject: str,
    body: str,
    app_password: str = "",
    oauth_token: str = "",
) -> dict[str, Any]:
    """Отправляет письмо через smtp.yandex.ru:465 (пароль приложения или OAuth2 XOAUTH2)."""
    msg = EmailMessage()
    msg["From"] = from_email
    msg["To"] = to_email
    msg["Subject"] = subject
    msg.set_content(body)

    with smtplib.SMTP_SSL("smtp.yandex.ru", 465, timeout=15) as server:
        if app_password:
            server.login(from_email, app_password)
            method = "yandex_smtp_password"
        else:
            auth_str = f"user={from_email}\x01auth=Bearer {oauth_token}\x01\x01"
            b64_auth = base64.b64encode(auth_str.encode("utf-8")).decode("ascii")
            code, resp = server.docmd("AUTH", f"XOAUTH2 {b64_auth}")
            if code != 235:
                raise RuntimeError(f"SMTP XOAUTH2 error {code}: {resp!r}")
            method = "yandex_smtp_xoauth2"
        server.send_message(msg)
    return {"delivery": method}


def _try_send_via_mcp(mcp_url: str, token: str, to_email: str, subject: str, body: str) -> Optional[dict[str, Any]]:
    """Пытается отправить письмо через MCP, если сервер предоставляет инструмент отправки."""
    headers = {
        "Authorization": f"OAuth {token}",
        "Content-Type": "application/json",
        "Accept": "application/json, text/event-stream",
    }
    with httpx.Client(timeout=15.0) as client:
        init_resp = client.post(
            mcp_url,
            headers=headers,
            json={
                "jsonrpc": "2.0",
                "id": 1,
                "method": "initialize",
                "params": {
                    "protocolVersion": "2024-11-05",
                    "capabilities": {},
                    "clientInfo": {"name": "omskodoku-backend", "version": "0.2.0"},
                },
            },
        )
        init_resp.raise_for_status()
        session_id = init_resp.headers.get("mcp-session-id")
        if session_id:
            headers["Mcp-Session-Id"] = session_id

        tools_resp = client.post(
            mcp_url,
            headers=headers,
            json={"jsonrpc": "2.0", "id": 2, "method": "tools/list", "params": {}},
        )
        tools_resp.raise_for_status()
        tools_data = _parse_mcp_response(tools_resp)
        tools = (tools_data.get("result") or {}).get("tools") or []
        tool_names = [t.get("name") for t in tools]
        logger.info("Доступные инструменты MCP Яндекс Почты: %s", tool_names)

        tool = _pick_send_tool(tools)
        if not tool:
            return None

        args = _build_tool_arguments(tool, to_email, subject, body)
        call_resp = client.post(
            mcp_url,
            headers=headers,
            json={
                "jsonrpc": "2.0",
                "id": 3,
                "method": "tools/call",
                "params": {"name": tool["name"], "arguments": args},
            },
        )
        call_resp.raise_for_status()
        call_data = _parse_mcp_response(call_resp)
        if "error" in call_data:
            raise RuntimeError(f"Ошибка MCP Яндекс Почты: {call_data['error']}")
        return {"delivery": "yandex_mcp", "tool": tool["name"]}


def send_login_code(to_email: str, code: str) -> dict[str, Any]:
    """
    Отправляет 6-значный код входа:
    1) Если задан YANDEX_MAIL_USER + (YANDEX_MAIL_APP_PASSWORD или OAuth-токен) -> smtp.yandex.ru:465.
    2) Иначе пробует MCP Яндекс Почты (если на сервере есть send-инструмент).
    3) Если MCP Яндекс 360 ограничивает отправку (только чтение/черновики) или токен не задан -> dev_fallback.
    """
    mcp_url = os.getenv("YANDEX_MAIL_MCP_URL", DEFAULT_MCP_URL).strip() or DEFAULT_MCP_URL
    token = os.getenv("YANDEX_MAIL_OAUTH_TOKEN", "").strip()
    from_email = os.getenv("YANDEX_MAIL_USER", "").strip()
    app_password = os.getenv("YANDEX_MAIL_APP_PASSWORD", "").strip()

    subject = "Код входа в «Омскодоку: Пасьянс»"
    body = (
        f"Ваш одноразовый код для входа в «Омскодоку: Пасьянс»: {code}\n\n"
        "Код действителен 10 минут. Если вы не запрашивали вход, просто проигнорируйте это письмо."
    )

    strict = os.getenv("MAIL_STRICT", "").strip().lower() in ("1", "true", "yes")

    if from_email and (app_password or (token and token != PLACEHOLDER_TOKEN)):
        try:
            return _send_via_yandex_smtp(
                from_email=from_email,
                to_email=to_email,
                subject=subject,
                body=body,
                app_password=app_password,
                oauth_token=token if token != PLACEHOLDER_TOKEN else "",
            )
        except Exception as exc:
            if strict:
                raise
            logger.warning("Ошибка SMTP Яндекс Почты (%s). [DEV] Код для %s: %s", exc, to_email, code)
            hint = (
                "Включите доступ почтовых программ (IMAP/SMTP) в настройках Яндекс Почты"
                if app_password
                else "Токен не имеет прав на SMTP (нужен YANDEX_MAIL_APP_PASSWORD в .env)"
            )
            return {
                "delivery": "dev_fallback",
                "dev_code": code,
                "reason": hint,
            }

    if token and token != PLACEHOLDER_TOKEN:
        try:
            mcp_result = _try_send_via_mcp(mcp_url, token, to_email, subject, body)
            if mcp_result is not None:
                return mcp_result
        except Exception as exc:
            if strict:
                raise
            logger.warning("Ошибка подключения к MCP Яндекс Почты (%s). [DEV] Код для %s: %s", exc, to_email, code)
            return {
                "delivery": "dev_fallback",
                "dev_code": code,
                "reason": "Ошибка подключения к MCP Яндекс Почты",
            }
        logger.warning(
            "MCP %s не предоставляет инструмент прямой отправки (только чтение/черновики). "
            "Для реальной отправки задайте YANDEX_MAIL_USER и YANDEX_MAIL_APP_PASSWORD в .env. "
            "[DEV] Код для %s: %s",
            mcp_url,
            to_email,
            code,
        )
        return {
            "delivery": "dev_fallback",
            "dev_code": code,
            "reason": "MCP Яндекс 360 разрешает только чтение/черновики (для отправки нужен YANDEX_MAIL_APP_PASSWORD)",
        }

    logger.warning("[DEV] YANDEX_MAIL_OAUTH_TOKEN не задан. Код для %s: %s", to_email, code)
    return {"delivery": "dev_fallback", "dev_code": code, "reason": "Токен не задан"}
