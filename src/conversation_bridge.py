from __future__ import annotations

import json
import os
import urllib.error
import urllib.request
from typing import Any


def _get_ls_env() -> tuple[str, str]:
    addr = (os.environ.get("ANTIGRAVITY_LS_ADDRESS") or "").strip()
    token = (os.environ.get("ANTIGRAVITY_CSRF_TOKEN") or "").strip()
    return addr, token


def has_conversation_api() -> bool:
    addr, token = _get_ls_env()
    return bool(addr and token)


def _call_conversation_service(method: str, body: dict[str, Any], timeout: float = 6.0) -> dict[str, Any]:
    addr, token = _get_ls_env()
    if not addr or not token:
        return {"ok": False, "reason": "no_ls_env"}

    url = f"http://{addr}/product.v1.ConversationService/{method}"
    data = json.dumps(body).encode("utf-8")
    req = urllib.request.Request(
        url,
        data=data,
        method="POST",
        headers={
            "Content-Type": "application/json",
            "Connect-Protocol-Version": "1",
            "x-antigravity-csrf-token": token,
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            raw = resp.read().decode("utf-8")
            parsed = json.loads(raw) if raw else {}
            return {"ok": True, "data": parsed}
    except urllib.error.HTTPError as exc:
        return {"ok": False, "reason": f"http_{exc.code}", "error": exc.read().decode("utf-8", "ignore")}
    except Exception as exc:
        return {"ok": False, "reason": "request_failed", "error": str(exc)}


def create_and_pin_conversation(
    title: str,
    prompt_text: str,
    tags: list[str] | None = None,
) -> dict[str, Any]:
    """Create a new Antigravity conversation and immediately pin it."""
    payload: dict[str, Any] = {
        "title": title.strip() or "DinoGarden Task",
        "tags": ["dino-garden", *(tags or [])],
        "prompt": [{"text": prompt_text}],
    }
    project_id = (os.environ.get("ANTIGRAVITY_PROJECT_ID") or "").strip()
    if project_id:
        payload["projectId"] = project_id

    created = _call_conversation_service("CreateConversation", payload)
    if not created.get("ok"):
        return created

    conv = created.get("data", {}).get("conversation", {})
    conv_id = str(conv.get("id") or "").strip()
    if not conv_id:
        return {"ok": False, "reason": "missing_conversation_id"}

    pin_res = pin_conversation(conv_id)
    return {
        "ok": True,
        "conversation_id": conv_id,
        "title": title.strip(),
        "pinned": bool(pin_res.get("ok")),
    }


def pin_conversation(conversation_id: str) -> dict[str, Any]:
    """Pin an existing Antigravity conversation by ID."""
    cid = str(conversation_id or "").strip()
    if not cid:
        return {"ok": False, "reason": "empty_conversation_id"}
    return _call_conversation_service(
        "UpdateConversation",
        {
            "conversationId": cid,
            "annotations": {"pinned": True},
        },
    )
