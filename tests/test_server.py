from __future__ import annotations

import asyncio
from pathlib import Path

from src.server import APP_URI, CARD_URI, create_server
from tests.test_sheets_sync import FakeSheetsService


def test_google_sheet_is_mandatory_prerequisite(tmp_path: Path):
    """Without Google Sheets service, DinoGarden blocks mutations and prompts onboarding."""
    mcp = create_server(tmp_path, sync_factory=lambda: None)

    async def _run():
        open_res = (await mcp.call_tool("open_dino_garden", {})).structured_content
        assert open_res["sheet_ready"] is False

        add_res = (
            await mcp.call_tool("add_idea", {"title": "不該在未連結 Sheet 時新增"})
        ).structured_content
        assert add_res["requires_sheet_setup"] is True
        assert add_res["stats"]["active_count"] == 0

    asyncio.run(_run())


def test_mcp_server_tools_and_resource(tmp_path: Path):
    fake_sheets = FakeSheetsService()
    mcp = create_server(tmp_path, sync_factory=lambda: fake_sheets)

    async def _run():
        tools = await mcp.list_tools()
        tool_names = {t.name for t in tools}
        assert {
            "open_dino_garden",
            "draft_idea_card",
            "add_idea",
            "list_ideas",
            "update_idea",
            "complete_idea",
            "reopen_idea",
            "freeze_idea",
            "thaw_idea",
            "sync_dino_garden",
            "app_get_state",
            "app_create_idea",
            "app_create_ideas_batch",
            "app_update_idea",
            "app_complete_idea",
            "app_reopen_idea",
            "app_freeze_idea",
            "app_thaw_idea",
            "app_launch_idea",
            "app_bind_conversation",
            "app_sync_sheets",
            "app_start_google_auth",
            "app_check_update",
            "app_apply_update",
        }.issubset(tool_names)

        # Opening garden auto-creates spreadsheet when service is authorized
        open_res = (await mcp.call_tool("open_dino_garden", {})).structured_content
        assert open_res["sheet_ready"] is True
        assert open_res["palette"] == "morandi"
        assert open_res["stats"]["active_count"] == 0
        assert open_res["sheet"]["spreadsheet_id"] != ""

        # Add idea via skill tool -> syncs to sheet
        add_res = (
            await mcp.call_tool(
                "add_idea",
                {
                    "title": "做一個像素風恐龍番茄鐘",
                    "notes": "專注 25 分鐘",
                    "priority": "P1",
                    "ttl_days": 7,
                    "outfit": "coder",
                },
            )
        ).structured_content
        assert add_res["stats"]["active_count"] == 1
        idea_id = add_res["ideas"][0]["id"]

        # Update & complete idea via app-only tools
        upd_res = (
            await mcp.call_tool(
                "app_update_idea",
                {"idea_id": idea_id, "priority": "P0", "extend_days": 7, "outfit": "astro"},
            )
        ).structured_content
        assert upd_res["ideas"][0]["priority"] == "P0"
        assert upd_res["ideas"][0]["outfit"] == "astro"

        done_res = (
            await mcp.call_tool("app_complete_idea", {"idea_id": idea_id})
        ).structured_content
        assert done_res["stats"]["active_count"] == 0
        assert done_res["stats"]["total_done"] == 1
        assert len(done_res["done_ideas"]) == 1

        # Reopen from fossil archive via public tool & update via public tool
        reopen_res = (
            await mcp.call_tool("reopen_idea", {"idea_id": idea_id, "extend_days": 5})
        ).structured_content
        assert reopen_res["stats"]["active_count"] == 1
        assert reopen_res["stats"]["total_done"] == 0

        pub_upd = (
            await mcp.call_tool("update_idea", {"idea_id": idea_id, "tags": ["v0.3", "ux"]})
        ).structured_content
        assert pub_upd["ideas"][0]["tags"] == ["v0.3", "ux"]

        pub_done = (
            await mcp.call_tool("complete_idea", {"idea_id": idea_id})
        ).structured_content
        assert pub_done["stats"]["active_count"] == 0
        assert pub_done["stats"]["total_done"] == 1

        # Test inline draft_idea_card (context multi-item mode) & batch create
        draft_res = (
            await mcp.call_tool(
                "draft_idea_card",
                {
                    "source_mode": "context",
                    "source_conversation_id": "conv-parent-1234",
                    "drafts": [
                        {"title": "點子一", "priority": "P1", "ttl_days": 5},
                        {"title": "點子二", "notes": "從對話抓出的", "priority": "P2"},
                    ],
                },
            )
        ).structured_content
        assert draft_res["source_mode"] == "context"
        assert len(draft_res["drafts"]) == 2
        assert draft_res["drafts"][0]["outfit"] != ""
        assert draft_res["drafts"][0]["source_conversation_id"] == "conv-parent-1234"

        batch_res = (
            await mcp.call_tool(
                "app_create_ideas_batch",
                {"items": draft_res["drafts"]},
            )
        ).structured_content
        assert len(batch_res["created_ideas"]) == 2
        assert batch_res["created_ideas"][0]["source_conversation_id"] == "conv-parent-1234"
        assert batch_res["stats"]["active_count"] == 2

        # Verify built HTML resources load cleanly
        resources = await mcp.read_resource(APP_URI)
        html_text = resources[0].content
        assert "<!doctype html>" in html_text.lower()
        assert "dinogarden" in html_text.lower()
        assert len(html_text) > 50_000

        card_resources = await mcp.read_resource(CARD_URI)
        card_html = card_resources[0].content
        assert "<!doctype html>" in card_html.lower()
        assert "dinogarden card" in card_html.lower()
        assert len(card_html) > 50_000

    asyncio.run(_run())
