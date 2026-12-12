from __future__ import annotations

import json
import os
import secrets
import tempfile
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

PROJECT_ROOT = Path(__file__).resolve().parent.parent

VALID_PRIORITIES = ("P0", "P1", "P2", "P3")
VALID_PALETTES = ("morandi", "pop")
VALID_OUTFITS = (
    "wizard",
    "skater",
    "aloha",
    "party",
    "brick",
    "street",
    "surfer",
    "astro",
    "artist",
    "coder",
)

DEFAULT_TZ = timezone(timedelta(hours=8))


def now_dt() -> datetime:
    return datetime.now(DEFAULT_TZ)


def parse_iso(value: str | None) -> datetime | None:
    if not value or not isinstance(value, str):
        return None
    try:
        dt = datetime.fromisoformat(value)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=DEFAULT_TZ)
        return dt
    except ValueError:
        return None


def get_data_dir(cli_data_dir: str | None = None) -> Path:
    raw = cli_data_dir or os.environ.get("DINOGARDEN_DATA_DIR")
    p = Path(raw).expanduser() if raw else (PROJECT_ROOT / "data")
    p.mkdir(parents=True, exist_ok=True)
    return p


def _default_state() -> dict[str, Any]:
    return {
        "version": 1,
        "palette": "morandi",
        "default_ttl_days": 14,
        "urgent_threshold_days": 3,
        "stats": {"total_done": 0},
        "sheet": {
            "spreadsheet_id": "",
            "spreadsheet_url": "",
            "sheet_title": "Ideas",
            "last_synced_at": None,
        },
        "ideas": [],
    }


def normalize_priority(priority: str | None) -> str:
    if not priority:
        return "P2"
    p = str(priority).strip().upper()
    return p if p in VALID_PRIORITIES else "P2"


def normalize_outfit(outfit: str | None, fallback_index: int = 0) -> str:
    if outfit:
        o = str(outfit).strip().lower()
        if o in VALID_OUTFITS:
            return o
    return VALID_OUTFITS[fallback_index % len(VALID_OUTFITS)]


def normalize_url(url: str | None) -> str:
    if not url:
        return ""
    clean = str(url).strip()
    if clean.startswith("http://") or clean.startswith("https://"):
        return clean
    return ""


def normalize_tags(tags: list[str] | str | None) -> list[str]:
    if not tags:
        return []
    if isinstance(tags, str):
        parts = [t.strip() for t in tags.split(",")]
    else:
        parts = [str(t).strip() for t in tags]
    seen: list[str] = []
    for p in parts:
        if p and p not in seen:
            seen.append(p)
    return seen


def compute_days_left(idea: dict[str, Any], ref_now: datetime | None = None) -> float:
    ref = ref_now or now_dt()
    exp = parse_iso(idea.get("expires_at"))
    if exp is None:
        return float(idea.get("ttl_days", 14))
    return (exp - ref).total_seconds() / 86400.0


def compute_quadrant(
    idea: dict[str, Any],
    ref_now: datetime | None = None,
    urgent_threshold_days: float = 3.0,
) -> str:
    priority = normalize_priority(idea.get("priority"))
    days_left = compute_days_left(idea, ref_now)
    important = priority in ("P0", "P1")
    urgent = days_left <= urgent_threshold_days
    if important and urgent:
        return "Q1"
    if important and not urgent:
        return "Q2"
    if not important and urgent:
        return "Q3"
    return "Q4"


class IdeaStore:
    """Atomic local JSON store for IdeaGarden state (${PLUGIN_DATA}/state.json)."""

    def __init__(self, data_dir: Path) -> None:
        self.data_dir = Path(data_dir)
        self.data_dir.mkdir(parents=True, exist_ok=True)
        self.state_path = self.data_dir / "state.json"

    def load_state(self) -> dict[str, Any]:
        if not self.state_path.exists():
            state = _default_state()
            self.save_state(state)
            return state
        try:
            raw = json.loads(self.state_path.read_text(encoding="utf-8"))
            if not isinstance(raw, dict):
                return _default_state()
        except Exception:
            return _default_state()

        merged = _default_state()
        merged.update(raw)
        if not isinstance(merged.get("stats"), dict):
            merged["stats"] = {"total_done": 0}
        if not isinstance(merged.get("sheet"), dict):
            merged["sheet"] = _default_state()["sheet"]
        if not isinstance(merged.get("ideas"), list):
            merged["ideas"] = []
        if merged.get("palette") not in VALID_PALETTES:
            merged["palette"] = "morandi"
        return merged

    def save_state(self, state: dict[str, Any]) -> None:
        self.data_dir.mkdir(parents=True, exist_ok=True)
        payload = json.dumps(state, ensure_ascii=False, indent=2)
        fd, tmp_name = tempfile.mkstemp(
            prefix=".state_", suffix=".tmp", dir=str(self.data_dir)
        )
        try:
            with os.fdopen(fd, "w", encoding="utf-8") as f:
                f.write(payload)
                f.flush()
                os.fsync(f.fileno())
            os.replace(tmp_name, self.state_path)
        finally:
            if os.path.exists(tmp_name):
                try:
                    os.unlink(tmp_name)
                except OSError:
                    pass

    def _enrich(
        self,
        idea: dict[str, Any],
        ref_now: datetime,
        urgent_threshold_days: float,
    ) -> dict[str, Any]:
        days_left = compute_days_left(idea, ref_now)
        copy = dict(idea)
        copy["priority"] = normalize_priority(copy.get("priority"))
        copy["outfit"] = normalize_outfit(copy.get("outfit"))
        copy["days_left"] = round(days_left, 2)
        copy["is_urgent"] = days_left <= urgent_threshold_days
        copy["is_expired"] = days_left <= 0.0
        copy["quadrant"] = compute_quadrant(copy, ref_now, urgent_threshold_days)
        return copy

    def list_ideas(
        self, include_done: bool = False, ref_now: datetime | None = None
    ) -> list[dict[str, Any]]:
        state = self.load_state()
        ref = ref_now or now_dt()
        thresh = float(state.get("urgent_threshold_days", 3))
        items: list[dict[str, Any]] = []
        for idea in state["ideas"]:
            status = idea.get("status", "active")
            if not include_done and status != "active":
                continue
            items.append(self._enrich(idea, ref, thresh))
        return items

    def list_done_ideas(
        self, limit: int = 50, ref_now: datetime | None = None
    ) -> list[dict[str, Any]]:
        state = self.load_state()
        ref = ref_now or now_dt()
        thresh = float(state.get("urgent_threshold_days", 3))
        done_items = [
            self._enrich(idea, ref, thresh)
            for idea in state["ideas"]
            if idea.get("status") == "done"
        ]
        done_items.sort(
            key=lambda x: str(x.get("done_at") or x.get("updated_at") or ""),
            reverse=True,
        )
        return done_items[:limit]

    def list_frozen_ideas(
        self, ref_now: datetime | None = None
    ) -> list[dict[str, Any]]:
        state = self.load_state()
        ref = ref_now or now_dt()
        thresh = float(state.get("urgent_threshold_days", 3))
        frozen_items = [
            self._enrich(idea, ref, thresh)
            for idea in state["ideas"]
            if idea.get("status") == "frozen"
        ]
        frozen_items.sort(
            key=lambda x: str(x.get("updated_at") or ""),
            reverse=True,
        )
        return frozen_items

    def outfit_collection_counts(self) -> dict[str, int]:
        state = self.load_state()
        counts: dict[str, int] = {}
        for idea in state["ideas"]:
            if idea.get("status") == "done":
                outfit = normalize_outfit(idea.get("outfit"))
                counts[outfit] = counts.get(outfit, 0) + 1
        return counts

    def get_idea(
        self, idea_id: str, ref_now: datetime | None = None
    ) -> dict[str, Any] | None:
        state = self.load_state()
        ref = ref_now or now_dt()
        thresh = float(state.get("urgent_threshold_days", 3))
        for idea in state["ideas"]:
            if idea.get("id") == idea_id:
                return self._enrich(idea, ref, thresh)
        return None

    def add_idea(
        self,
        title: str,
        notes: str = "",
        priority: str = "P2",
        ttl_days: float | None = None,
        outfit: str | None = None,
        tags: list[str] | str | None = None,
        source_conversation_id: str = "",
        source_conversation_title: str = "",
        url: str = "",
        ref_now: datetime | None = None,
    ) -> dict[str, Any]:
        clean_title = (title or "").strip()
        if not clean_title:
            raise ValueError("title cannot be empty")

        state = self.load_state()
        ref = ref_now or now_dt()
        default_ttl = float(state.get("default_ttl_days", 14))
        ttl = float(ttl_days) if ttl_days is not None else default_ttl
        ttl = max(0.5, ttl)

        existing_ids = {i.get("id") for i in state["ideas"]}
        date_part = ref.strftime("%Y%m%d")
        new_id = f"dg_{date_part}_{secrets.token_hex(2)}"
        while new_id in existing_ids:
            new_id = f"dg_{date_part}_{secrets.token_hex(2)}"

        expires = ref + timedelta(days=ttl)
        now_iso = ref.isoformat(timespec="seconds")

        new_idea: dict[str, Any] = {
            "id": new_id,
            "title": clean_title,
            "notes": (notes or "").strip(),
            "priority": normalize_priority(priority),
            "outfit": normalize_outfit(outfit, fallback_index=len(state["ideas"])),
            "created_at": now_iso,
            "expires_at": expires.isoformat(timespec="seconds"),
            "ttl_days": round(ttl, 2) if ttl % 1 else int(ttl),
            "status": "active",
            "done_at": None,
            "tags": normalize_tags(tags),
            "source_conversation_id": str(source_conversation_id or "").strip(),
            "source_conversation_title": str(source_conversation_title or "").strip(),
            "url": normalize_url(url),
            "frozen_days_left": None,
            "sheet_row": None,
            "updated_at": now_iso,
        }
        state["ideas"].append(new_idea)
        self.save_state(state)
        thresh = float(state.get("urgent_threshold_days", 3))
        return self._enrich(new_idea, ref, thresh)

    def update_idea(
        self,
        idea_id: str,
        *,
        priority: str | None = None,
        extend_days: float | None = None,
        set_days_left: float | None = None,
        expires_at: str | None = None,
        title: str | None = None,
        notes: str | None = None,
        outfit: str | None = None,
        tags: list[str] | str | None = None,
        url: str | None = None,
        source_conversation_id: str | None = None,
        source_conversation_title: str | None = None,
        ref_now: datetime | None = None,
    ) -> dict[str, Any] | None:
        state = self.load_state()
        ref = ref_now or now_dt()
        thresh = float(state.get("urgent_threshold_days", 3))

        target: dict[str, Any] | None = None
        for idea in state["ideas"]:
            if idea.get("id") == idea_id:
                target = idea
                break
        if target is None:
            return None

        if title is not None and title.strip():
            target["title"] = title.strip()
        if notes is not None:
            target["notes"] = notes.strip()
        if priority is not None:
            target["priority"] = normalize_priority(priority)
        if outfit is not None:
            target["outfit"] = normalize_outfit(outfit)
        if tags is not None:
            target["tags"] = normalize_tags(tags)
        if url is not None:
            target["url"] = normalize_url(url)
        if source_conversation_id is not None:
            target["source_conversation_id"] = str(source_conversation_id).strip()
        if source_conversation_title is not None:
            target["source_conversation_title"] = str(source_conversation_title).strip()

        if expires_at is not None:
            parsed = parse_iso(expires_at)
            if parsed is not None:
                target["expires_at"] = parsed.isoformat(timespec="seconds")
        elif set_days_left is not None:
            new_exp = ref + timedelta(days=float(set_days_left))
            target["expires_at"] = new_exp.isoformat(timespec="seconds")
            if float(set_days_left) > float(target.get("ttl_days", 14)):
                target["ttl_days"] = round(float(set_days_left), 2)
        elif extend_days is not None:
            cur_exp = parse_iso(target.get("expires_at")) or ref
            base = cur_exp if cur_exp > ref else ref
            new_exp = base + timedelta(days=float(extend_days))
            target["expires_at"] = new_exp.isoformat(timespec="seconds")
            new_days_left = (new_exp - ref).total_seconds() / 86400.0
            if new_days_left > float(target.get("ttl_days", 14)):
                target["ttl_days"] = round(new_days_left, 2)

        target["updated_at"] = ref.isoformat(timespec="seconds")
        self.save_state(state)
        return self._enrich(target, ref, thresh)

    def mark_done(
        self, idea_id: str, ref_now: datetime | None = None
    ) -> dict[str, Any] | None:
        state = self.load_state()
        ref = ref_now or now_dt()
        thresh = float(state.get("urgent_threshold_days", 3))
        for idea in state["ideas"]:
            if idea.get("id") == idea_id:
                now_iso = ref.isoformat(timespec="seconds")
                was_active = idea.get("status", "active") == "active"
                idea["status"] = "done"
                idea["done_at"] = now_iso
                idea["updated_at"] = now_iso
                if was_active:
                    stats = state.setdefault("stats", {"total_done": 0})
                    stats["total_done"] = int(stats.get("total_done", 0)) + 1
                self.save_state(state)
                return self._enrich(idea, ref, thresh)
        return None

    def reopen_idea(
        self,
        idea_id: str,
        extend_days: float | None = None,
        ref_now: datetime | None = None,
    ) -> dict[str, Any] | None:
        state = self.load_state()
        ref = ref_now or now_dt()
        thresh = float(state.get("urgent_threshold_days", 3))
        for idea in state["ideas"]:
            if idea.get("id") == idea_id:
                was_done = idea.get("status") == "done"
                now_iso = ref.isoformat(timespec="seconds")
                idea["status"] = "active"
                idea["done_at"] = None
                if extend_days is not None:
                    cur_exp = parse_iso(idea.get("expires_at")) or ref
                    base = cur_exp if cur_exp > ref else ref
                    new_exp = base + timedelta(days=float(extend_days))
                    idea["expires_at"] = new_exp.isoformat(timespec="seconds")
                    new_days = (new_exp - ref).total_seconds() / 86400.0
                    if new_days > float(idea.get("ttl_days", 14)):
                        idea["ttl_days"] = round(new_days, 2)
                idea["updated_at"] = now_iso
                if was_done:
                    stats = state.setdefault("stats", {"total_done": 0})
                    stats["total_done"] = max(0, int(stats.get("total_done", 0)) - 1)
                self.save_state(state)
                return self._enrich(idea, ref, thresh)
        return None

    def freeze_idea(
        self, idea_id: str, ref_now: datetime | None = None
    ) -> dict[str, Any] | None:
        """Pause an active idea in Icebox (freezes remaining days countdown)."""
        state = self.load_state()
        ref = ref_now or now_dt()
        thresh = float(state.get("urgent_threshold_days", 3))
        for idea in state["ideas"]:
            if idea.get("id") == idea_id:
                rem = max(1.0, round(compute_days_left(idea, ref), 2))
                idea["status"] = "frozen"
                idea["frozen_days_left"] = rem
                idea["updated_at"] = ref.isoformat(timespec="seconds")
                self.save_state(state)
                return self._enrich(idea, ref, thresh)
        return None

    def thaw_idea(
        self,
        idea_id: str,
        min_days: float = 7.0,
        ref_now: datetime | None = None,
    ) -> dict[str, Any] | None:
        """Restore a frozen idea back onto the active track with paused days intact."""
        state = self.load_state()
        ref = ref_now or now_dt()
        thresh = float(state.get("urgent_threshold_days", 3))
        for idea in state["ideas"]:
            if idea.get("id") == idea_id:
                saved = idea.get("frozen_days_left")
                days = max(float(min_days), float(saved)) if saved is not None else float(min_days)
                new_exp = ref + timedelta(days=days)
                idea["status"] = "active"
                idea["expires_at"] = new_exp.isoformat(timespec="seconds")
                idea["frozen_days_left"] = None
                if days > float(idea.get("ttl_days", 14)):
                    idea["ttl_days"] = round(days, 2)
                idea["updated_at"] = ref.isoformat(timespec="seconds")
                self.save_state(state)
                return self._enrich(idea, ref, thresh)
        return None

    def set_palette(self, palette: str) -> str:
        clean = str(palette or "").strip().lower()
        if clean not in VALID_PALETTES:
            raise ValueError(f"Unsupported palette: {palette}")
        state = self.load_state()
        state["palette"] = clean
        self.save_state(state)
        return clean

    def set_sheet_row(self, idea_id: str, row: int) -> None:
        state = self.load_state()
        for idea in state["ideas"]:
            if idea.get("id") == idea_id:
                idea["sheet_row"] = int(row)
                self.save_state(state)
                return

    def update_sheet_meta(
        self,
        *,
        spreadsheet_id: str | None = None,
        spreadsheet_url: str | None = None,
        sheet_title: str | None = None,
        last_synced_at: str | None = None,
    ) -> dict[str, Any]:
        state = self.load_state()
        sheet = state.setdefault("sheet", _default_state()["sheet"])
        if spreadsheet_id is not None:
            sheet["spreadsheet_id"] = spreadsheet_id
        if spreadsheet_url is not None:
            sheet["spreadsheet_url"] = spreadsheet_url
        if sheet_title is not None:
            sheet["sheet_title"] = sheet_title
        if last_synced_at is not None:
            sheet["last_synced_at"] = last_synced_at
        self.save_state(state)
        return sheet
