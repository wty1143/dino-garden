from __future__ import annotations

import builtins
import re
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

from src.sheets_sync import HEADERS, SHEET_TITLE, SheetsSync
from src.store import IdeaStore

TZ = timezone(timedelta(hours=8))


class _Exec:
    def __init__(self, fn):
        self._fn = fn

    def execute(self):
        return self._fn()


class FakeSheetsService:
    """In-memory Google Sheets v4 API mock."""

    def __init__(self) -> None:
        self.files: dict[str, dict[str, Any]] = {}
        self.batch_updates: list[dict[str, Any]] = []
        self._counter = 0

    def spreadsheets(self):
        return self

    def create(self, body: dict[str, Any]):
        def _run():
            self._counter += 1
            sid = f"sheet_{self._counter}"
            tabs = body.get("sheets", [{"properties": {"title": "Sheet1"}}])
            tab_title = tabs[0]["properties"]["title"]
            self.files[sid] = {
                "title": body["properties"]["title"],
                "tab_title": tab_title,
                "rows": [],
            }
            return {
                "spreadsheetId": sid,
                "spreadsheetUrl": f"https://docs.google.com/spreadsheets/d/{sid}/edit",
                "sheets": [{"properties": {"sheetId": 0, "title": tab_title}}],
            }

        return _Exec(_run)

    def batchUpdate(self, spreadsheetId: str, body: dict[str, Any]):
        def _run():
            self.batch_updates.append({"id": spreadsheetId, "body": body})
            return {"spreadsheetId": spreadsheetId}

        return _Exec(_run)

    def values(self):
        return self

    def _parse_range(self, sid: str, rng: str):
        tab, cell_part = rng.split("!")
        assert tab == self.files[sid]["tab_title"]
        m = re.match(r"([A-Z]+)(\d+)(?::([A-Z]+)(\d+)?)?", cell_part)
        assert m, f"Unsupported mock range: {rng}"
        start_col = ord(m.group(1)) - ord("A")
        start_row = int(m.group(2))
        end_col = ord(m.group(3)) - ord("A") if m.group(3) else start_col
        end_row = int(m.group(4)) if m.group(4) else None
        return start_col, start_row, end_col, end_row

    def get(self, spreadsheetId: str, range: str):
        def _run():
            rows = self.files[spreadsheetId]["rows"]
            sc, sr, ec, er = self._parse_range(spreadsheetId, range)
            max_r = er if er is not None else len(rows)
            out = []
            for r_idx in builtins.range(sr, max_r + 1):
                if r_idx - 1 < len(rows):
                    row = rows[r_idx - 1]
                    out.append(row[sc : ec + 1])
            return {"values": out}

        return _Exec(_run)

    def update(self, spreadsheetId: str, range: str, valueInputOption: str, body: dict[str, Any]):
        def _run():
            rows = self.files[spreadsheetId]["rows"]
            sc, sr, ec, _ = self._parse_range(spreadsheetId, range)
            vals = body["values"]
            for offset, row_vals in enumerate(vals):
                target_idx = sr - 1 + offset
                while len(rows) <= target_idx:
                    rows.append([])
                row = rows[target_idx]
                needed = sc + len(row_vals)
                if len(row) < needed:
                    row.extend([""] * (needed - len(row)))
                for c_off, val in enumerate(row_vals):
                    row[sc + c_off] = val
            return {"updatedRange": range}

        return _Exec(_run)

    def append(
        self,
        spreadsheetId: str,
        range: str,
        valueInputOption: str,
        insertDataOption: str,
        body: dict[str, Any],
    ):
        def _run():
            rows = self.files[spreadsheetId]["rows"]
            start_row_num = len(rows) + 1
            for row_vals in body["values"]:
                rows.append(list(row_vals))
            end_row_num = len(rows)
            tab = self.files[spreadsheetId]["tab_title"]
            return {
                "updates": {
                    "updatedRange": f"{tab}!A{start_row_num}:L{end_row_num}",
                }
            }

        return _Exec(_run)


def test_local_first_when_not_authenticated(tmp_path: Path):
    store = IdeaStore(tmp_path)
    idea = store.add_idea("無登入也可以存")
    sync = SheetsSync(store, service_factory=lambda: None)

    res = sync.upsert_idea(idea["id"])
    assert res == {"synced": False, "reason": "not_authenticated"}


def test_auto_create_sheet_upsert_and_mark_done(tmp_path: Path):
    store = IdeaStore(tmp_path)
    fake = FakeSheetsService()
    sync = SheetsSync(store, service_factory=lambda: fake)

    ref = datetime(2026, 12, 12, 14, 0, 0, tzinfo=TZ)
    idea = store.add_idea(
        "Dino 配件測試", notes="寫測試", priority="P1", outfit="coder", ref_now=ref
    )

    res = sync.upsert_idea(idea["id"])
    assert res["synced"] is True
    assert res["sheet_row"] == 2
    sid = res["spreadsheet_id"]

    # Check state.json recorded spreadsheet_id & row
    saved_state = store.load_state()
    assert saved_state["sheet"]["spreadsheet_id"] == sid
    assert saved_state["ideas"][0]["sheet_row"] == 2

    # Check Sheet contents
    sheet_rows = fake.files[sid]["rows"]
    assert sheet_rows[0] == HEADERS
    assert sheet_rows[1][0] == idea["id"]
    assert sheet_rows[1][1] == "Dino 配件測試"
    assert sheet_rows[1][4] == "active"
    assert sheet_rows[1][5] == "coder"

    # Mark done and sync -> updates existing row 2, no duplicate row 3
    store.mark_done(idea["id"], ref_now=ref + timedelta(hours=2))
    res2 = sync.upsert_idea(idea["id"])
    assert res2["synced"] is True
    assert res2["sheet_row"] == 2
    assert len(fake.files[sid]["rows"]) == 2
    assert fake.files[sid]["rows"][1][4] == "done"
    assert fake.files[sid]["rows"][1][9] != ""


def test_pull_merge_imports_external_rows(tmp_path: Path):
    store = IdeaStore(tmp_path)
    fake = FakeSheetsService()
    sync = SheetsSync(store, service_factory=lambda: fake)

    ref = datetime(2026, 12, 12, 10, 0, 0, tzinfo=TZ)
    local = store.add_idea("本機靈感", priority="P2", ref_now=ref)
    ensured = sync.ensure_spreadsheet()
    sid = ensured["spreadsheet_id"]

    # Simulate another row added directly in Google Sheets
    fake.files[sid]["rows"].append(
        [
            "ig_20261212_ext1",
            "表單直接新增的點子",
            "從手機試算表打的",
            "P0",
            "active",
            "astro",
            ref.isoformat(),
            (ref + timedelta(days=5)).isoformat(),
            "5",
            "",
            "mobile",
            (ref + timedelta(minutes=10)).isoformat(),
        ]
    )

    merge_res = sync.pull_merge()
    assert merge_res["synced"] is True
    assert merge_res["imported"] == 1
    assert merge_res["pushed_remote"] == 1

    all_ids = {i["id"]: i for i in store.list_ideas(include_done=True)}
    assert "ig_20261212_ext1" in all_ids
    assert all_ids["ig_20261212_ext1"]["outfit"] == "astro"
    assert local["id"] in all_ids
    assert len(fake.files[sid]["rows"]) == 3
