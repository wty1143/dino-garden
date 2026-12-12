from __future__ import annotations

import argparse
import base64
import os
import random
from pathlib import Path
from typing import Any

from mcp.server.mcpserver import MCPServer
from mcp.types import CallToolResult, Icon, TextContent

from . import __version__
from .conversation_bridge import (
    create_and_pin_conversation,
    has_conversation_api,
    pin_conversation,
)
from .google_auth import get_auth_status, run_interactive_auth
from .sheets_sync import SheetsSync
from .store import (
    PROJECT_ROOT,
    VALID_OUTFITS,
    IdeaStore,
    get_data_dir,
    normalize_outfit,
    normalize_priority,
    normalize_tags,
    normalize_url,
)
from .updater import apply_update, check_for_updates, get_short_head

APP_URI = "ui://dinogarden/app.html"
CARD_URI = "ui://dinogarden/card.html"

INLINE_CARD_META = {"ui": {"resourceUri": CARD_URI}}

PANE_META = {
    "ui": {"resourceUri": APP_URI},
    "com.google.antigravity/ui": {
        "entrypoints": [
            {"type": "aux_pane", "title": "DinoGarden"},
            {"type": "global", "title": "DinoGarden"},
        ]
    },
}

APP_ONLY_META = {"ui": {"visibility": ["app"]}}


def _load_logo_icons() -> list[Icon]:
    logo_path = PROJECT_ROOT / "assets" / "logo.svg"
    if not logo_path.exists():
        return []
    encoded = base64.b64encode(logo_path.read_bytes()).decode("ascii")
    return [
        Icon(
            src=f"data:image/svg+xml;base64,{encoded}",
            mimeType="image/svg+xml",
            sizes=["128x128"],
        )
    ]


def _build_payload(
    store: IdeaStore,
    sync: SheetsSync,
    extra: dict[str, Any] | None = None,
) -> dict[str, Any]:
    state = store.load_state()
    ideas = store.list_ideas(include_done=False)
    done_ideas = store.list_done_ideas(limit=50)
    frozen_ideas = store.list_frozen_ideas()
    collection = store.outfit_collection_counts()
    auth = get_auth_status(store.data_dir)
    connected = sync.has_service()
    if connected and not auth.get("authorized"):
        auth["authorized"] = True

    sheet = state.get("sheet", {})
    sheet_ready = bool(connected and (sheet.get("spreadsheet_id") or "").strip())

    urgent_count = sum(1 for i in ideas if i.get("is_urgent"))
    expired_count = sum(1 for i in ideas if i.get("is_expired"))

    payload: dict[str, Any] = {
        "version": __version__,
        "git_commit": get_short_head(),
        "palette": "morandi",
        "default_ttl_days": state.get("default_ttl_days", 14),
        "urgent_threshold_days": state.get("urgent_threshold_days", 3),
        "sheet_ready": sheet_ready,
        "can_launch_conversation": has_conversation_api(),
        "stats": {
            "active_count": len(ideas),
            "urgent_count": urgent_count,
            "expired_count": expired_count,
            "frozen_count": len(frozen_ideas),
            "total_done": int(state.get("stats", {}).get("total_done", 0)),
        },
        "collection": collection,
        "sheet": sheet,
        "auth": auth,
        "ideas": ideas,
        "frozen_ideas": frozen_ideas,
        "done_ideas": done_ideas,
    }
    if extra:
        payload.update(extra)
    return payload


def create_server(
    data_dir: Path, sync_factory: Any | None = None
) -> MCPServer:
    mcp = MCPServer("dino-garden")
    store = IdeaStore(data_dir)
    sync = SheetsSync(store, service_factory=sync_factory)
    logo_icons = _load_logo_icons()

    def _require_sheet() -> dict[str, Any]:
        try:
            return sync.ensure_spreadsheet()
        except Exception as exc:
            return {"synced": False, "reason": f"error: {exc}"}

    def _safe_upsert(idea_id: str) -> dict[str, Any]:
        try:
            return sync.upsert_idea(idea_id)
        except Exception as exc:
            return {"synced": False, "reason": f"error: {exc}"}

    @mcp.resource(
        APP_URI,
        name="DinoGarden",
        mime_type="text/html;profile=mcp-app",
        meta={"ui": {"prefersBorder": False}},
    )
    def app_html() -> str:
        override = os.environ.get("DINOGARDEN_APP_HTML")
        html_path = (
            Path(override) if override else (PROJECT_ROOT / "ui" / "dist" / "app.html")
        )
        if not html_path.exists():
            return "<html><body><h3>DinoGarden UI 尚未建置，請於 ui/ 執行 npm run build</h3></body></html>"
        return html_path.read_text(encoding="utf-8")

    @mcp.resource(
        CARD_URI,
        name="DinoGarden 靈感確認卡",
        mime_type="text/html;profile=mcp-app",
        meta={"ui": {"prefersBorder": False}},
    )
    def card_html() -> str:
        override = os.environ.get("DINOGARDEN_CARD_HTML")
        html_path = (
            Path(override) if override else (PROJECT_ROOT / "ui" / "dist" / "card.html")
        )
        if not html_path.exists():
            return "<html><body><h3>DinoGarden Card UI 尚未建置，請於 ui/ 執行 npm run build</h3></body></html>"
        return html_path.read_text(encoding="utf-8")

    @mcp.tool(
        name="draft_idea_card",
        title="預覽並確認 DinoGarden 靈感卡片",
        icons=logo_icons,
        meta=INLINE_CARD_META,
    )
    def draft_idea_card(
        drafts: list[dict[str, Any]],
        source_mode: str = "story",
        source_conversation_id: str = "",
        source_conversation_title: str = "",
    ) -> CallToolResult:
        """在對話中顯示可手動微調的靈感預覽卡片（支援單筆或多筆勾選），讓使用者按「新增」或「取消」。"""
        if sync.has_service():
            _require_sheet()
        normalized: list[dict[str, Any]] = []
        pool = list(VALID_OUTFITS)
        random.shuffle(pool)
        default_conv = str(source_conversation_id or "").strip()
        default_conv_title = str(source_conversation_title or "").strip()
        for idx, raw in enumerate(drafts or []):
            if not isinstance(raw, dict):
                continue
            title = str(raw.get("title", "")).strip()
            if not title:
                continue
            raw_outfit = str(raw.get("outfit", "")).strip().lower()
            chosen_outfit = (
                raw_outfit if raw_outfit in VALID_OUTFITS else pool[idx % len(pool)]
            )
            try:
                ttl = float(raw.get("ttl_days", 14))
                ttl = max(1.0, ttl)
            except (TypeError, ValueError):
                ttl = 14.0
            conv_id = str(raw.get("source_conversation_id") or default_conv).strip()
            conv_title = str(raw.get("source_conversation_title") or default_conv_title).strip()
            normalized.append(
                {
                    "title": title,
                    "notes": str(raw.get("notes", "")).strip(),
                    "priority": normalize_priority(raw.get("priority")),
                    "ttl_days": int(ttl) if ttl % 1 == 0 else round(ttl, 1),
                    "outfit": normalize_outfit(chosen_outfit),
                    "tags": normalize_tags(raw.get("tags")),
                    "url": normalize_url(raw.get("url")),
                    "source_conversation_id": conv_id,
                    "source_conversation_title": conv_title,
                    "checked": True,
                }
            )

        payload = _build_payload(
            store,
            sync,
            {
                "source_mode": "context" if source_mode == "context" else "story",
                "drafts": normalized,
            },
        )
        text = (
            f"已在對話中產生 {len(normalized)} 筆 DinoGarden 靈感草稿卡片，"
            "請使用者直接在卡片中微調欄位後點選「新增」或「取消」。"
        )
        return CallToolResult(
            content=[TextContent(type="text", text=text)],
            structuredContent=payload,
        )

    @mcp.tool(
        name="open_dino_garden",
        title="DinoGarden",
        icons=logo_icons,
        meta=PANE_META,
    )
    def open_dino_garden() -> CallToolResult:
        """開啟 DinoGarden 莫蘭迪恐龍靈感花園（Sidecar / 全頁檢視）。"""
        # Auto-create spreadsheet if user already authorized Google Sheets
        if sync.has_service():
            _require_sheet()
        payload = _build_payload(store, sync)
        if not payload["sheet_ready"]:
            text = (
                "DinoGarden 尚未連結 Google Sheets。"
                "請在開啟的 DinoGarden 面板點選「🔐 授權並建立 Google Sheets」完成一次性設定。"
            )
        else:
            s = payload["stats"]
            text = (
                f"DinoGarden v{__version__}：目前花園裡有 {s['active_count']} 隻靈感恐龍"
                f"（緊急 {s['urgent_count']} 隻，已過期 {s['expired_count']} 隻），"
                f"累積完成 {s['total_done']} 筆。"
            )
        return CallToolResult(
            content=[TextContent(type="text", text=text)],
            structuredContent=payload,
        )

    @mcp.tool(title="新增靈感至 DinoGarden")
    def add_idea(
        title: str,
        notes: str = "",
        priority: str = "P2",
        ttl_days: float = 14,
        outfit: str = "",
        tags: list[str] | None = None,
        url: str = "",
        source_conversation_id: str = "",
        source_conversation_title: str = "",
    ) -> CallToolResult:
        """新增一筆靈感至 DinoGarden 並同步至 Google Sheets（必須先連結 Google Sheets）。"""
        ensured = _require_sheet()
        if not ensured.get("synced"):
            payload = _build_payload(
                store,
                sync,
                {
                    "requires_sheet_setup": True,
                    "sync_result": ensured,
                },
            )
            text = (
                "無法新增靈感：DinoGarden 需要先連結並建立 Google Sheets。"
                "請先打開 DinoGarden（open_dino_garden）並完成 Google Sheets 授權設定。"
            )
            return CallToolResult(
                content=[TextContent(type="text", text=text)],
                structuredContent=payload,
            )

        idea = store.add_idea(
            title=title,
            notes=notes,
            priority=priority,
            ttl_days=ttl_days,
            outfit=outfit or None,
            tags=tags,
            url=url,
            source_conversation_id=source_conversation_id,
            source_conversation_title=source_conversation_title,
        )
        sync_res = _safe_upsert(idea["id"])
        payload = _build_payload(
            store,
            sync,
            {"last_action": {"type": "add", "idea": idea, "sync": sync_res}},
        )
        text = (
            f"已孵化靈感「{idea['title']}」（{idea['id']}，{idea['priority']}，"
            f"穿搭：{idea['outfit']}，剩 {idea['days_left']} 天）並已同步至 Google Sheets。"
        )
        return CallToolResult(
            content=[TextContent(type="text", text=text)],
            structuredContent=payload,
        )

    @mcp.tool(title="列出 DinoGarden 靈感")
    def list_ideas(include_done: bool = False) -> CallToolResult:
        """查詢 DinoGarden 中目前活躍（或包含已完成）的靈感清單。"""
        ideas = store.list_ideas(include_done=include_done)
        payload = _build_payload(store, sync)
        if not payload["sheet_ready"]:
            text = "DinoGarden 尚未連結 Google Sheets，請先完成授權並建立試算表。"
        elif not ideas:
            text = "DinoGarden 目前空空的，還沒有活躍的靈感恐龍！"
        else:
            lines = [
                f"- [{i['quadrant']}][{i['priority']}] {i['title']} "
                f"(id={i['id']}, outfit={i['outfit']}, 剩 {i['days_left']} 天, status={i['status']})"
                for i in ideas
            ]
            text = f"共 {len(ideas)} 筆靈感：\n" + "\n".join(lines)
        return CallToolResult(
            content=[TextContent(type="text", text=text)],
            structuredContent=payload,
        )

    @mcp.tool(title="更新 DinoGarden 靈感（延期 / 調優先級 / 換裝 / 編輯）")
    def update_idea(
        idea_id: str,
        priority: str | None = None,
        extend_days: float | None = None,
        set_days_left: float | None = None,
        title: str | None = None,
        notes: str | None = None,
        outfit: str | None = None,
        tags: list[str] | None = None,
        url: str | None = None,
    ) -> CallToolResult:
        """修改既有靈感的優先級、期限、標題、備註、穿搭、標籤或參考連結，並同步至 Google Sheets。"""
        ensured = _require_sheet()
        if not ensured.get("synced"):
            payload = _build_payload(
                store, sync, {"requires_sheet_setup": True, "sync_result": ensured}
            )
            return CallToolResult(
                content=[TextContent(type="text", text="無法更新：請先開啟 DinoGarden 完成 Google Sheets 連結。")],
                structuredContent=payload,
            )
        updated = store.update_idea(
            idea_id,
            priority=priority,
            extend_days=extend_days,
            set_days_left=set_days_left,
            title=title,
            notes=notes,
            outfit=outfit,
            tags=tags,
            url=url,
        )
        if updated is None:
            payload = _build_payload(store, sync, {"error": f"Idea not found: {idea_id}"})
            return CallToolResult(
                content=[TextContent(type="text", text=f"找不到靈感 ID：{idea_id}")],
                structuredContent=payload,
            )
        sync_res = _safe_upsert(idea_id)
        payload = _build_payload(store, sync, {"sync_result": sync_res, "selected_id": idea_id})
        text = (
            f"已更新靈感「{updated['title']}」（{updated['priority']}，"
            f"穿搭：{updated['outfit']}，剩 {updated['days_left']} 天）並同步至 Google Sheets。"
        )
        return CallToolResult(
            content=[TextContent(type="text", text=text)],
            structuredContent=payload,
        )

    @mcp.tool(title="完成 / 關閉 DinoGarden 靈感")
    def complete_idea(idea_id: str) -> CallToolResult:
        """將指定靈感標記為 done（移入化石博物館並同步更新 Google Sheets）。"""
        ensured = _require_sheet()
        if not ensured.get("synced"):
            payload = _build_payload(
                store, sync, {"requires_sheet_setup": True, "sync_result": ensured}
            )
            return CallToolResult(
                content=[TextContent(type="text", text="無法完成：請先開啟 DinoGarden 完成 Google Sheets 連結。")],
                structuredContent=payload,
            )
        done_item = store.mark_done(idea_id)
        if done_item is None:
            payload = _build_payload(store, sync, {"error": f"Idea not found: {idea_id}"})
            return CallToolResult(
                content=[TextContent(type="text", text=f"找不到靈感 ID：{idea_id}")],
                structuredContent=payload,
            )
        sync_res = _safe_upsert(idea_id)
        payload = _build_payload(store, sync, {"sync_result": sync_res, "completed_id": idea_id})
        text = f"已完成靈感「{done_item['title']}」（{idea_id}），Google Sheets 已標記為 done。"
        return CallToolResult(
            content=[TextContent(type="text", text=text)],
            structuredContent=payload,
        )

    @mcp.tool(title="復活已完成的 DinoGarden 靈感")
    def reopen_idea(idea_id: str, extend_days: float | None = None) -> CallToolResult:
        """將化石博物館中的已完成靈感復活回花園，並同步 Google Sheets 為 active。"""
        ensured = _require_sheet()
        if not ensured.get("synced"):
            payload = _build_payload(
                store, sync, {"requires_sheet_setup": True, "sync_result": ensured}
            )
            return CallToolResult(
                content=[TextContent(type="text", text="無法復活：請先開啟 DinoGarden 完成 Google Sheets 連結。")],
                structuredContent=payload,
            )
        restored = store.reopen_idea(idea_id, extend_days=extend_days)
        if restored is None:
            payload = _build_payload(store, sync, {"error": f"Idea not found: {idea_id}"})
            return CallToolResult(
                content=[TextContent(type="text", text=f"找不到靈感 ID：{idea_id}")],
                structuredContent=payload,
            )
        sync_res = _safe_upsert(idea_id)
        payload = _build_payload(store, sync, {"sync_result": sync_res, "selected_id": idea_id})
        text = f"已將「{restored['title']}」從化石博物館復活回花園（剩 {restored['days_left']} 天）！"
        return CallToolResult(
            content=[TextContent(type="text", text=text)],
            structuredContent=payload,
        )

    @mcp.tool(title="讓 DinoGarden 靈感冬眠（暫停倒數）")
    def freeze_idea(idea_id: str) -> CallToolResult:
        """將靈感移入冷凍庫冬眠並暫停到期倒數，同步更新 Google Sheets 為 frozen。"""
        ensured = _require_sheet()
        if not ensured.get("synced"):
            payload = _build_payload(store, sync, {"requires_sheet_setup": True, "sync_result": ensured})
            return CallToolResult(
                content=[TextContent(type="text", text="無法冬眠：請先開啟 DinoGarden 完成 Google Sheets 連結。")],
                structuredContent=payload,
            )
        frozen = store.freeze_idea(idea_id)
        if frozen is None:
            payload = _build_payload(store, sync, {"error": f"Idea not found: {idea_id}"})
            return CallToolResult(content=[TextContent(type="text", text=f"找不到靈感 ID：{idea_id}")], structuredContent=payload)
        sync_res = _safe_upsert(idea_id)
        payload = _build_payload(store, sync, {"sync_result": sync_res})
        return CallToolResult(
            content=[TextContent(type="text", text=f"已將「{frozen['title']}」放入冷凍庫冬眠（暫停倒數）。")],
            structuredContent=payload,
        )

    @mcp.tool(title="解凍 DinoGarden 冬眠靈感")
    def thaw_idea(idea_id: str) -> CallToolResult:
        """將冬眠中的靈感解凍回花園賽道，同步更新 Google Sheets 為 active。"""
        ensured = _require_sheet()
        if not ensured.get("synced"):
            payload = _build_payload(store, sync, {"requires_sheet_setup": True, "sync_result": ensured})
            return CallToolResult(
                content=[TextContent(type="text", text="無法解凍：請先開啟 DinoGarden 完成 Google Sheets 連結。")],
                structuredContent=payload,
            )
        thawed = store.thaw_idea(idea_id)
        if thawed is None:
            payload = _build_payload(store, sync, {"error": f"Idea not found: {idea_id}"})
            return CallToolResult(content=[TextContent(type="text", text=f"找不到靈感 ID：{idea_id}")], structuredContent=payload)
        sync_res = _safe_upsert(idea_id)
        payload = _build_payload(store, sync, {"sync_result": sync_res, "selected_id": idea_id})
        return CallToolResult(
            content=[TextContent(type="text", text=f"已將「{thawed['title']}」解凍回花園（剩 {thawed['days_left']} 天）！")],
            structuredContent=payload,
        )

    @mcp.tool(title="同步 DinoGarden 與 Google Sheets")
    def sync_dino_garden() -> CallToolResult:
        """與 Google Sheets 雙向同步（若尚未建表則自動建立 DinoGarden 試算表）。"""
        try:
            sync_res = sync.pull_merge()
        except Exception as exc:
            sync_res = {"synced": False, "reason": f"error: {exc}"}
        payload = _build_payload(store, sync, {"sync_result": sync_res})
        if sync_res.get("synced"):
            text = (
                f"Google Sheets 同步完成！試算表：{sync_res.get('spreadsheet_url')} "
                f"(匯入 {sync_res.get('imported', 0)}、更新 {sync_res.get('updated_local', 0)}、"
                f"上傳 {sync_res.get('pushed_remote', 0)})。"
            )
        else:
            text = (
                f"尚未連結 Google Sheets（{sync_res.get('reason', 'not_authenticated')}），"
                "請開啟 DinoGarden 完成 Google 授權。"
            )
        return CallToolResult(
            content=[TextContent(type="text", text=text)],
            structuredContent=payload,
        )

    @mcp.tool(meta=APP_ONLY_META)
    def app_get_state() -> CallToolResult:
        if sync.has_service():
            _require_sheet()
        payload = _build_payload(store, sync)
        return CallToolResult(
            content=[TextContent(type="text", text="OK")],
            structuredContent=payload,
        )

    @mcp.tool(meta=APP_ONLY_META)
    def app_create_idea(
        title: str,
        notes: str = "",
        priority: str = "P2",
        ttl_days: float = 14,
        outfit: str = "",
        tags: list[str] | None = None,
    ) -> CallToolResult:
        ensured = _require_sheet()
        if not ensured.get("synced"):
            payload = _build_payload(
                store,
                sync,
                {"requires_sheet_setup": True, "sync_result": ensured},
            )
            return CallToolResult(
                content=[TextContent(type="text", text="Google Sheets setup required")],
                structuredContent=payload,
            )

        idea = store.add_idea(
            title=title,
            notes=notes,
            priority=priority,
            ttl_days=ttl_days,
            outfit=outfit or None,
            tags=tags,
        )
        sync_res = _safe_upsert(idea["id"])
        payload = _build_payload(
            store, sync, {"sync_result": sync_res, "selected_id": idea["id"]}
        )
        return CallToolResult(
            content=[TextContent(type="text", text="Created")],
            structuredContent=payload,
        )

    @mcp.tool(meta=APP_ONLY_META)
    def app_create_ideas_batch(items: list[dict[str, Any]]) -> CallToolResult:
        ensured = _require_sheet()
        if not ensured.get("synced"):
            payload = _build_payload(
                store,
                sync,
                {"requires_sheet_setup": True, "sync_result": ensured},
            )
            return CallToolResult(
                content=[TextContent(type="text", text="Google Sheets setup required")],
                structuredContent=payload,
            )

        created: list[dict[str, Any]] = []
        sync_results: list[dict[str, Any]] = []
        for raw in items or []:
            if not isinstance(raw, dict):
                continue
            title = str(raw.get("title", "")).strip()
            if not title:
                continue
            try:
                ttl = float(raw.get("ttl_days", 14))
            except (TypeError, ValueError):
                ttl = 14.0
            idea = store.add_idea(
                title=title,
                notes=str(raw.get("notes", "")).strip(),
                priority=str(raw.get("priority", "P2")),
                ttl_days=ttl,
                outfit=str(raw.get("outfit", "")).strip() or None,
                tags=raw.get("tags"),
                url=str(raw.get("url", "")).strip(),
                source_conversation_id=str(raw.get("source_conversation_id", "")).strip(),
                source_conversation_title=str(raw.get("source_conversation_title", "")).strip(),
            )
            sr = _safe_upsert(idea["id"])
            created.append(idea)
            sync_results.append(sr)

        payload = _build_payload(
            store,
            sync,
            {
                "created_ideas": created,
                "sync_results": sync_results,
                "selected_id": created[-1]["id"] if created else None,
            },
        )
        return CallToolResult(
            content=[TextContent(type="text", text=f"Created {len(created)} ideas")],
            structuredContent=payload,
        )

    @mcp.tool(meta=APP_ONLY_META)
    def app_update_idea(
        idea_id: str,
        priority: str | None = None,
        extend_days: float | None = None,
        set_days_left: float | None = None,
        expires_at: str | None = None,
        title: str | None = None,
        notes: str | None = None,
        outfit: str | None = None,
        tags: list[str] | None = None,
        url: str | None = None,
    ) -> CallToolResult:
        ensured = _require_sheet()
        if not ensured.get("synced"):
            payload = _build_payload(
                store,
                sync,
                {"requires_sheet_setup": True, "sync_result": ensured},
            )
            return CallToolResult(
                content=[TextContent(type="text", text="Google Sheets setup required")],
                structuredContent=payload,
            )

        updated = store.update_idea(
            idea_id,
            priority=priority,
            extend_days=extend_days,
            set_days_left=set_days_left,
            expires_at=expires_at,
            title=title,
            notes=notes,
            outfit=outfit,
            tags=tags,
            url=url,
        )
        if updated is None:
            payload = _build_payload(store, sync, {"error": f"Idea not found: {idea_id}"})
            return CallToolResult(
                content=[TextContent(type="text", text="Not found")],
                structuredContent=payload,
            )
        sync_res = _safe_upsert(idea_id)
        payload = _build_payload(
            store, sync, {"sync_result": sync_res, "selected_id": idea_id}
        )
        return CallToolResult(
            content=[TextContent(type="text", text="Updated")],
            structuredContent=payload,
        )

    @mcp.tool(meta=APP_ONLY_META)
    def app_complete_idea(idea_id: str) -> CallToolResult:
        ensured = _require_sheet()
        if not ensured.get("synced"):
            payload = _build_payload(
                store,
                sync,
                {"requires_sheet_setup": True, "sync_result": ensured},
            )
            return CallToolResult(
                content=[TextContent(type="text", text="Google Sheets setup required")],
                structuredContent=payload,
            )

        done_item = store.mark_done(idea_id)
        if done_item is None:
            payload = _build_payload(store, sync, {"error": f"Idea not found: {idea_id}"})
            return CallToolResult(
                content=[TextContent(type="text", text="Not found")],
                structuredContent=payload,
            )
        sync_res = _safe_upsert(idea_id)
        payload = _build_payload(
            store, sync, {"sync_result": sync_res, "completed_id": idea_id}
        )
        return CallToolResult(
            content=[TextContent(type="text", text="Completed")],
            structuredContent=payload,
        )

    @mcp.tool(meta=APP_ONLY_META)
    def app_reopen_idea(
        idea_id: str, extend_days: float | None = None
    ) -> CallToolResult:
        ensured = _require_sheet()
        if not ensured.get("synced"):
            payload = _build_payload(
                store,
                sync,
                {"requires_sheet_setup": True, "sync_result": ensured},
            )
            return CallToolResult(
                content=[TextContent(type="text", text="Google Sheets setup required")],
                structuredContent=payload,
            )
        restored = store.reopen_idea(idea_id, extend_days=extend_days)
        if restored is None:
            payload = _build_payload(store, sync, {"error": f"Idea not found: {idea_id}"})
            return CallToolResult(
                content=[TextContent(type="text", text="Not found")],
                structuredContent=payload,
            )
        sync_res = _safe_upsert(idea_id)
        payload = _build_payload(
            store, sync, {"sync_result": sync_res, "selected_id": idea_id}
        )
        return CallToolResult(
            content=[TextContent(type="text", text="Reopened")],
            structuredContent=payload,
        )

    @mcp.tool(meta=APP_ONLY_META)
    def app_freeze_idea(idea_id: str) -> CallToolResult:
        ensured = _require_sheet()
        if not ensured.get("synced"):
            payload = _build_payload(store, sync, {"requires_sheet_setup": True, "sync_result": ensured})
            return CallToolResult(content=[TextContent(type="text", text="Google Sheets setup required")], structuredContent=payload)
        frozen = store.freeze_idea(idea_id)
        if frozen is None:
            payload = _build_payload(store, sync, {"error": f"Idea not found: {idea_id}"})
            return CallToolResult(content=[TextContent(type="text", text="Not found")], structuredContent=payload)
        sync_res = _safe_upsert(idea_id)
        payload = _build_payload(store, sync, {"sync_result": sync_res})
        return CallToolResult(content=[TextContent(type="text", text="Frozen")], structuredContent=payload)

    @mcp.tool(meta=APP_ONLY_META)
    def app_thaw_idea(idea_id: str) -> CallToolResult:
        ensured = _require_sheet()
        if not ensured.get("synced"):
            payload = _build_payload(store, sync, {"requires_sheet_setup": True, "sync_result": ensured})
            return CallToolResult(content=[TextContent(type="text", text="Google Sheets setup required")], structuredContent=payload)
        thawed = store.thaw_idea(idea_id)
        if thawed is None:
            payload = _build_payload(store, sync, {"error": f"Idea not found: {idea_id}"})
            return CallToolResult(content=[TextContent(type="text", text="Not found")], structuredContent=payload)
        sync_res = _safe_upsert(idea_id)
        payload = _build_payload(store, sync, {"sync_result": sync_res, "selected_id": idea_id})
        return CallToolResult(content=[TextContent(type="text", text="Thawed")], structuredContent=payload)

    @mcp.tool(meta=APP_ONLY_META)
    def app_launch_idea(idea_id: str) -> CallToolResult:
        """Create and pin a new Antigravity conversation to work on this dino idea."""
        idea = store.get_idea(idea_id)
        if idea is None:
            payload = _build_payload(store, sync, {"error": f"Idea not found: {idea_id}"})
            return CallToolResult(content=[TextContent(type="text", text="Not found")], structuredContent=payload)

        prompt_parts = [
            f"開始執行 DinoGarden 靈感「{idea['title']}」（{idea['priority']}）：",
            idea.get("notes") or "",
            f"參考連結：{idea['url']}" if idea.get("url") else "",
            f"標籤：{', '.join('#' + t for t in idea.get('tags', []))}" if idea.get("tags") else "",
            "請先幫我整理執行計畫或下一步行動。",
        ]
        prompt_text = "\n".join(p for p in prompt_parts if p)

        launch_res = create_and_pin_conversation(
            title=idea["title"],
            prompt_text=prompt_text,
            tags=idea.get("tags") or [],
        )
        if launch_res.get("ok") and launch_res.get("conversation_id"):
            store.update_idea(
                idea_id,
                source_conversation_id=launch_res["conversation_id"],
                source_conversation_title=idea["title"],
            )
            _safe_upsert(idea_id)
        else:
            launch_res["prompt_text"] = prompt_text

        payload = _build_payload(store, sync, {"launch_result": launch_res, "selected_id": idea_id})
        return CallToolResult(
            content=[TextContent(type="text", text="Launched" if launch_res.get("ok") else launch_res.get("reason", "Fallback"))],
            structuredContent=payload,
        )

    @mcp.tool(meta=APP_ONLY_META)
    def app_bind_conversation(
        idea_id: str, conversation_id: str, title: str = ""
    ) -> CallToolResult:
        """Bind a newly launched conversation to the idea and pin it if LS env is available."""
        pin_res = pin_conversation(conversation_id)
        updated = store.update_idea(
            idea_id,
            source_conversation_id=conversation_id,
            source_conversation_title=title or None,
        )
        if updated:
            _safe_upsert(idea_id)
        payload = _build_payload(
            store,
            sync,
            {"pin_result": pin_res, "selected_id": idea_id},
        )
        return CallToolResult(
            content=[TextContent(type="text", text="Bound")],
            structuredContent=payload,
        )

    @mcp.tool(meta=APP_ONLY_META)
    def app_sync_sheets() -> CallToolResult:
        try:
            sync_res = sync.pull_merge()
        except Exception as exc:
            sync_res = {"synced": False, "reason": f"error: {exc}"}
        payload = _build_payload(store, sync, {"sync_result": sync_res})
        return CallToolResult(
            content=[TextContent(type="text", text="Synced" if sync_res.get("synced") else "RequiresAuth")],
            structuredContent=payload,
        )

    @mcp.tool(meta=APP_ONLY_META)
    def app_start_google_auth() -> CallToolResult:
        res = run_interactive_auth(store.data_dir)
        sync_res = None
        if res.get("ok"):
            try:
                sync_res = sync.pull_merge()
            except Exception as exc:
                sync_res = {"synced": False, "reason": f"error: {exc}"}
        payload = _build_payload(store, sync, {"auth_result": res, "sync_result": sync_res})
        return CallToolResult(
            content=[TextContent(type="text", text="Authorized" if res.get("ok") else res.get("error", "Error"))],
            structuredContent=payload,
        )

    @mcp.tool(meta=APP_ONLY_META)
    def app_check_update() -> CallToolResult:
        info = check_for_updates()
        payload = _build_payload(store, sync, {"update_info": info})
        return CallToolResult(
            content=[TextContent(type="text", text="UpdateAvailable" if info.get("update_available") else "UpToDate")],
            structuredContent=payload,
        )

    @mcp.tool(meta=APP_ONLY_META)
    def app_apply_update() -> CallToolResult:
        res = apply_update()
        info = check_for_updates() if res.get("ok") else None
        payload = _build_payload(store, sync, {"update_result": res, "update_info": info})
        return CallToolResult(
            content=[TextContent(type="text", text=res.get("message") or res.get("error", "Error"))],
            structuredContent=payload,
        )

    return mcp


def main() -> None:
    parser = argparse.ArgumentParser(description="DinoGarden MCP App Server")
    parser.add_argument("--data-dir", default=None, help="Persistent plugin data directory")
    args, _ = parser.parse_known_args()
    data_dir = get_data_dir(args.data_dir)
    mcp = create_server(data_dir)
    mcp.run(transport="stdio")


if __name__ == "__main__":
    main()
