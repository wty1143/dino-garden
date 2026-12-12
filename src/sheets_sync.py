from __future__ import annotations

import re
import socket
from typing import Any, Callable

from .google_auth import build_sheets_service
from .store import (
    IdeaStore,
    normalize_outfit,
    normalize_priority,
    normalize_tags,
    normalize_url,
    now_dt,
    parse_iso,
)

SHEET_TITLE = "Ideas"
SPREADSHEET_TITLE_PREFIX = "DinoGarden - My Ideas"


def default_spreadsheet_title() -> str:
    host = socket.gethostname().split(".")[0].strip()
    return f"{SPREADSHEET_TITLE_PREFIX} ({host})" if host else SPREADSHEET_TITLE_PREFIX

HEADERS = [
    "id",
    "title",
    "notes",
    "priority",
    "status",
    "outfit",
    "created_at",
    "expires_at",
    "ttl_days",
    "done_at",
    "tags",
    "updated_at",
    "source_conversation_id",
    "source_conversation_title",
    "url",
]

_ROW_RANGE_RE = re.compile(r"!(?:[A-Z]+)(\d+):")


def idea_to_row(idea: dict[str, Any]) -> list[Any]:
    tags = idea.get("tags") or []
    tags_str = ", ".join(tags) if isinstance(tags, list) else str(tags)
    return [
        str(idea.get("id", "")),
        str(idea.get("title", "")),
        str(idea.get("notes", "")),
        normalize_priority(idea.get("priority")),
        str(idea.get("status", "active")),
        normalize_outfit(idea.get("outfit")),
        str(idea.get("created_at", "")),
        str(idea.get("expires_at", "")),
        idea.get("ttl_days", 14),
        str(idea.get("done_at") or ""),
        tags_str,
        str(idea.get("updated_at", "")),
        str(idea.get("source_conversation_id", "")),
        str(idea.get("source_conversation_title", "")),
        normalize_url(idea.get("url")),
    ]


def row_to_idea(row: list[Any], sheet_row: int) -> dict[str, Any] | None:
    if not row or not str(row[0]).strip():
        return None
    padded = list(row) + [""] * max(0, len(HEADERS) - len(row))
    raw_ttl = padded[8]
    try:
        ttl_val: int | float = float(raw_ttl) if raw_ttl != "" else 14
        if ttl_val % 1 == 0:
            ttl_val = int(ttl_val)
    except (TypeError, ValueError):
        ttl_val = 14

    status = str(padded[4]).strip().lower() or "active"
    if status not in ("active", "done", "frozen"):
        status = "active"

    return {
        "id": str(padded[0]).strip(),
        "title": str(padded[1]).strip(),
        "notes": str(padded[2]).strip(),
        "priority": normalize_priority(str(padded[3])),
        "status": status,
        "outfit": normalize_outfit(str(padded[5])),
        "created_at": str(padded[6]).strip(),
        "expires_at": str(padded[7]).strip(),
        "ttl_days": ttl_val,
        "done_at": str(padded[9]).strip() or None,
        "tags": normalize_tags(str(padded[10])),
        "updated_at": str(padded[11]).strip() or str(padded[6]).strip(),
        "source_conversation_id": str(padded[12]).strip(),
        "source_conversation_title": str(padded[13]).strip(),
        "url": normalize_url(str(padded[14])),
        "sheet_row": sheet_row,
    }


def _extract_row_from_range(updated_range: str) -> int | None:
    m = _ROW_RANGE_RE.search(updated_range or "")
    if m:
        return int(m.group(1))
    # Fallback for single cell like "Ideas!A5"
    tail = re.search(r"(\d+)$", updated_range or "")
    return int(tail.group(1)) if tail else None


class SheetsSync:
    """Google Sheets synchronization helper with graceful Local-First fallback."""

    def __init__(
        self,
        store: IdeaStore,
        service_factory: Callable[[], Any] | None = None,
    ) -> None:
        self.store = store
        self._service_factory = service_factory or (
            lambda: build_sheets_service(self.store.data_dir)
        )

    def _get_service(self):
        return self._service_factory()

    def has_service(self) -> bool:
        return self._get_service() is not None

    def ensure_spreadsheet(self) -> dict[str, Any]:
        svc = self._get_service()
        if svc is None:
            return {"synced": False, "reason": "not_authenticated"}

        state = self.store.load_state()
        sheet_meta = state.get("sheet", {})
        sid = (sheet_meta.get("spreadsheet_id") or "").strip()
        if sid:
            return {
                "synced": True,
                "created": False,
                "spreadsheet_id": sid,
                "spreadsheet_url": sheet_meta.get("spreadsheet_url")
                or f"https://docs.google.com/spreadsheets/d/{sid}/edit",
                "sheet_title": sheet_meta.get("sheet_title") or SHEET_TITLE,
            }

        body = {
            "properties": {"title": default_spreadsheet_title()},
            "sheets": [
                {
                    "properties": {
                        "title": SHEET_TITLE,
                        "gridProperties": {"frozenRowCount": 1},
                    }
                }
            ],
        }
        created = svc.spreadsheets().create(body=body).execute()
        sid = created["spreadsheetId"]
        url = created.get("spreadsheetUrl") or (
            f"https://docs.google.com/spreadsheets/d/{sid}/edit"
        )
        tab_id = created["sheets"][0]["properties"]["sheetId"]

        svc.spreadsheets().values().update(
            spreadsheetId=sid,
            range=f"{SHEET_TITLE}!A1:O1",
            valueInputOption="USER_ENTERED",
            body={"values": [HEADERS]},
        ).execute()

        # Style header row nicely (soft slate background + bold text)
        svc.spreadsheets().batchUpdate(
            spreadsheetId=sid,
            body={
                "requests": [
                    {
                        "repeatCell": {
                            "range": {
                                "sheetId": tab_id,
                                "startRowIndex": 0,
                                "endRowIndex": 1,
                                "startColumnIndex": 0,
                                "endColumnIndex": len(HEADERS),
                            },
                            "cell": {
                                "userEnteredFormat": {
                                    "backgroundColor": {
                                        "red": 0.92,
                                        "green": 0.94,
                                        "blue": 0.93,
                                    },
                                    "textFormat": {"bold": True},
                                }
                            },
                            "fields": "userEnteredFormat(backgroundColor,textFormat)",
                        }
                    }
                ]
            },
        ).execute()

        self.store.update_sheet_meta(
            spreadsheet_id=sid,
            spreadsheet_url=url,
            sheet_title=SHEET_TITLE,
        )
        return {
            "synced": True,
            "created": True,
            "spreadsheet_id": sid,
            "spreadsheet_url": url,
            "sheet_title": SHEET_TITLE,
        }

    def _find_row_by_id(
        self, svc: Any, sid: str, tab: str, idea_id: str, hint_row: int | None
    ) -> int | None:
        if hint_row and hint_row >= 2:
            res = (
                svc.spreadsheets()
                .values()
                .get(spreadsheetId=sid, range=f"{tab}!A{hint_row}:A{hint_row}")
                .execute()
            )
            vals = res.get("values", [])
            if vals and vals[0] and str(vals[0][0]).strip() == idea_id:
                return hint_row

        res = (
            svc.spreadsheets()
            .values()
            .get(spreadsheetId=sid, range=f"{tab}!A2:A")
            .execute()
        )
        for idx, row in enumerate(res.get("values", []), start=2):
            if row and str(row[0]).strip() == idea_id:
                return idx
        return None

    def upsert_idea(self, idea_id: str) -> dict[str, Any]:
        svc = self._get_service()
        if svc is None:
            return {"synced": False, "reason": "not_authenticated"}

        ensured = self.ensure_spreadsheet()
        if not ensured.get("synced"):
            return ensured

        idea = self.store.get_idea(idea_id)
        if idea is None:
            return {"synced": False, "reason": "idea_not_found"}

        sid = ensured["spreadsheet_id"]
        tab = ensured["sheet_title"]
        row_values = [idea_to_row(idea)]

        row_num = self._find_row_by_id(svc, sid, tab, idea_id, idea.get("sheet_row"))
        if row_num is not None:
            svc.spreadsheets().values().update(
                spreadsheetId=sid,
                range=f"{tab}!A{row_num}:O{row_num}",
                valueInputOption="USER_ENTERED",
                body={"values": row_values},
            ).execute()
            self.store.set_sheet_row(idea_id, row_num)
        else:
            resp = (
                svc.spreadsheets()
                .values()
                .append(
                    spreadsheetId=sid,
                    range=f"{tab}!A1:O1",
                    valueInputOption="USER_ENTERED",
                    insertDataOption="INSERT_ROWS",
                    body={"values": row_values},
                )
                .execute()
            )
            updated_range = resp.get("updates", {}).get("updatedRange", "")
            row_num = _extract_row_from_range(updated_range)
            if row_num:
                self.store.set_sheet_row(idea_id, row_num)

        self.store.update_sheet_meta(
            last_synced_at=now_dt().isoformat(timespec="seconds")
        )
        return {
            "synced": True,
            "spreadsheet_id": sid,
            "spreadsheet_url": ensured["spreadsheet_url"],
            "sheet_row": row_num,
        }

    def pull_merge(self) -> dict[str, Any]:
        svc = self._get_service()
        if svc is None:
            return {"synced": False, "reason": "not_authenticated"}

        ensured = self.ensure_spreadsheet()
        if not ensured.get("synced"):
            return ensured

        sid = ensured["spreadsheet_id"]
        tab = ensured["sheet_title"]

        res = (
            svc.spreadsheets()
            .values()
            .get(spreadsheetId=sid, range=f"{tab}!A2:O")
            .execute()
        )
        raw_rows = res.get("values", [])

        remote_by_id: dict[str, dict[str, Any]] = {}
        for idx, row in enumerate(raw_rows, start=2):
            parsed = row_to_idea(row, sheet_row=idx)
            if parsed:
                remote_by_id[parsed["id"]] = parsed

        state = self.store.load_state()
        local_by_id = {i["id"]: i for i in state["ideas"] if "id" in i}

        imported = 0
        updated_local = 0
        pushed_remote = 0

        # Merge remote rows into local
        for rid, r_idea in remote_by_id.items():
            l_idea = local_by_id.get(rid)
            if l_idea is None:
                state["ideas"].append(r_idea)
                if r_idea.get("status") == "done":
                    stats = state.setdefault("stats", {"total_done": 0})
                    stats["total_done"] = int(stats.get("total_done", 0)) + 1
                imported += 1
            else:
                l_idea["sheet_row"] = r_idea["sheet_row"]
                r_ts = parse_iso(r_idea.get("updated_at"))
                l_ts = parse_iso(l_idea.get("updated_at"))
                if r_ts and (not l_ts or r_ts > l_ts):
                    was_active = l_idea.get("status", "active") == "active"
                    l_idea.update(r_idea)
                    if was_active and r_idea.get("status") == "done":
                        stats = state.setdefault("stats", {"total_done": 0})
                        stats["total_done"] = int(stats.get("total_done", 0)) + 1
                    updated_local += 1
                elif l_ts and (not r_ts or l_ts > r_ts):
                    row_num = r_idea["sheet_row"]
                    svc.spreadsheets().values().update(
                        spreadsheetId=sid,
                        range=f"{tab}!A{row_num}:O{row_num}",
                        valueInputOption="USER_ENTERED",
                        body={"values": [idea_to_row(l_idea)]},
                    ).execute()
                    pushed_remote += 1

        self.store.save_state(state)

        # Push local ideas that do not yet exist in Sheet
        for lid in list(local_by_id.keys()):
            if lid not in remote_by_id:
                up = self.upsert_idea(lid)
                if up.get("synced"):
                    pushed_remote += 1

        now_iso = now_dt().isoformat(timespec="seconds")
        self.store.update_sheet_meta(last_synced_at=now_iso)
        return {
            "synced": True,
            "created": ensured.get("created", False),
            "spreadsheet_id": sid,
            "spreadsheet_url": ensured["spreadsheet_url"],
            "imported": imported,
            "updated_local": updated_local,
            "pushed_remote": pushed_remote,
            "last_synced_at": now_iso,
        }
