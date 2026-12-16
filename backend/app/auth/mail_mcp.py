import json
import logging
import os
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
    """Находит инструмент отправки письма в списке инструментов MCP Яндекс Почты."""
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

    if "subject" in props:
        args["subject"] = subject
    elif "title" in props:
        args["title"] = subject
    else:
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


def send_login_code(to_email: str, code: str) -> dict[str, Any]:
    """
    Отправляет 6-значный код входа через HTTP MCP-сервер Яндекс Почты.
    Если OAuth-токен не задан (плейсхолдер), работает в dev-режиме с выводом кода в лог.
    """
    mcp_url = os.getenv("YANDEX_MAIL_MCP_URL", DEFAULT_MCP_URL).strip() or DEFAULT_MCP_URL
    token = os.getenv("YANDEX_MAIL_OAUTH_TOKEN", "").strip()

    if not token or token == PLACEHOLDER_TOKEN:
        logger.warning("[DEV] YANDEX_MAIL_OAUTH_TOKEN не задан. Код для %s: %s", to_email, code)
        return {"delivery": "dev_fallback", "dev_code": code}

    subject = "Код входа в «Омскодоку: Пасьянс»"
    body = (
        f"Ваш одноразовый код для входа в «Омскодоку: Пасьянс»: {code}\n\n"
        "Код действителен 10 минут. Если вы не запрашивали вход, просто проигнорируйте это письмо."
    )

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

        tool = _pick_send_tool(tools)
        if not tool:
            raise RuntimeError("В MCP Яндекс Почты не найден инструмент отправки писем")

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
