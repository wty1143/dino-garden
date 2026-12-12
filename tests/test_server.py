from __future__ import annotations

import asyncio
from pathlib import Path

from src.server import APP_URI, create_server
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
            "add_idea",
            "list_ideas",
            "update_idea",
            "complete_idea",
            "reopen_idea",
            "sync_dino_garden",
            "app_get_state",
            "app_create_idea",
            "app_update_idea",
            "app_complete_idea",
            "app_reopen_idea",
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

        # Verify built HTML resource loads cleanly
        resources = await mcp.read_resource(APP_URI)
        html_text = resources[0].content
        assert "<!doctype html>" in html_text.lower()
        assert "dinogarden" in html_text.lower()
        assert len(html_text) > 50_000

    asyncio.run(_run())
