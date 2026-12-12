from __future__ import annotations

from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest

from src.store import IdeaStore

TZ = timezone(timedelta(hours=8))


def test_init_and_add_idea_defaults(tmp_path: Path):
    store = IdeaStore(tmp_path)
    ref = datetime(2026, 12, 12, 12, 0, 0, tzinfo=TZ)

    idea = store.add_idea("做一個恐龍番茄鐘", ref_now=ref)
    assert idea["id"].startswith("dg_20261212_")
    assert idea["priority"] == "P2"
    assert idea["ttl_days"] == 14
    assert idea["days_left"] == 14.0
    assert idea["is_urgent"] is False
    assert idea["is_expired"] is False
    assert idea["quadrant"] == "Q4"
    assert (tmp_path / "state.json").exists()


def test_quadrants_and_urgency_boundaries(tmp_path: Path):
    store = IdeaStore(tmp_path)
    ref = datetime(2026, 12, 12, 12, 0, 0, tzinfo=TZ)

    q1 = store.add_idea("緊急重要", priority="P0", ttl_days=2, outfit="astro", ref_now=ref)
    q2 = store.add_idea("不急重要", priority="P1", ttl_days=10, outfit="wizard", ref_now=ref)
    q3 = store.add_idea("緊急次要", priority="P2", ttl_days=3, outfit="street", ref_now=ref)
    q4 = store.add_idea("不急次要", priority="P3", ttl_days=14, outfit="coder", ref_now=ref)

    assert q1["quadrant"] == "Q1" and q1["is_urgent"] is True
    assert q2["quadrant"] == "Q2" and q2["is_urgent"] is False
    assert q3["quadrant"] == "Q3" and q3["is_urgent"] is True
    assert q4["quadrant"] == "Q4" and q4["is_urgent"] is False

    # 4 days later: q1 is expired (-2 days), q2 still Q2 (6 days), q3 expired (-1 day)
    later = ref + timedelta(days=4)
    listed = {i["id"]: i for i in store.list_ideas(ref_now=later)}
    assert listed[q1["id"]]["is_expired"] is True
    assert listed[q1["id"]]["days_left"] == -2.0
    assert listed[q2["id"]]["quadrant"] == "Q2"


def test_extend_drag_outfit_and_mark_done(tmp_path: Path):
    store = IdeaStore(tmp_path)
    ref = datetime(2026, 12, 12, 12, 0, 0, tzinfo=TZ)
    idea = store.add_idea("測試延期與換裝", priority="P1", ttl_days=2, outfit="wizard", ref_now=ref)
    assert idea["quadrant"] == "Q1"

    # Extend +7 days -> moves from Q1 (urgent) back to Q2 (not urgent)
    extended = store.update_idea(idea["id"], extend_days=7, outfit="surfer", ref_now=ref)
    assert extended is not None
    assert extended["days_left"] == 9.0
    assert extended["quadrant"] == "Q2"
    assert extended["outfit"] == "surfer"

    # Drag back to Q3 (P2 + urgent)
    dragged = store.update_idea(idea["id"], priority="P2", set_days_left=2.0, ref_now=ref)
    assert dragged is not None
    assert dragged["quadrant"] == "Q3"
    assert dragged["is_urgent"] is True

    # Mark done
    done_item = store.mark_done(idea["id"], ref_now=ref + timedelta(hours=1))
    assert done_item is not None
    assert done_item["status"] == "done"
    assert done_item["done_at"] is not None
    assert store.list_ideas(include_done=False) == []
    assert len(store.list_ideas(include_done=True)) == 1
    assert store.load_state()["stats"]["total_done"] == 1

    # Idempotent mark_done does not double-count total_done
    store.mark_done(idea["id"], ref_now=ref + timedelta(hours=2))
    assert store.load_state()["stats"]["total_done"] == 1
    assert len(store.list_done_ideas()) == 1

    # Reopen from fossil archive restores active status & decrements total_done
    reopened = store.reopen_idea(idea["id"], extend_days=7, ref_now=ref + timedelta(hours=3))
    assert reopened is not None
    assert reopened["status"] == "active"
    assert reopened["done_at"] is None
    assert store.load_state()["stats"]["total_done"] == 0
    assert len(store.list_ideas(include_done=False)) == 1
    assert store.list_done_ideas() == []


def test_palette_switching(tmp_path: Path):
    store = IdeaStore(tmp_path)
    assert store.set_palette("pop") == "pop"
    assert store.load_state()["palette"] == "pop"
    with pytest.raises(ValueError):
        store.set_palette("neon_invalid")


def test_freeze_thaw_url_and_outfit_collection(tmp_path: Path):
    store = IdeaStore(tmp_path)
    ref = datetime(2026, 12, 13, 2, 0, 0, tzinfo=TZ)
    idea = store.add_idea(
        "冬眠與參考連結測試",
        priority="P1",
        ttl_days=10,
        outfit="astro",
        url="https://github.com/wty1143/dino-garden",
        source_conversation_id="conv-abc",
        source_conversation_title="DinoGarden 開發",
        ref_now=ref,
    )
    assert idea["url"] == "https://github.com/wty1143/dino-garden"
    assert idea["source_conversation_title"] == "DinoGarden 開發"

    # Freeze pauses countdown at 10 days
    frozen = store.freeze_idea(idea["id"], ref_now=ref)
    assert frozen is not None
    assert frozen["status"] == "frozen"
    assert frozen["frozen_days_left"] == 10.0
    assert store.list_ideas(include_done=False) == []
    assert len(store.list_frozen_ideas()) == 1

    # Thaw 20 days later restores >= 10 remaining days
    thawed = store.thaw_idea(idea["id"], ref_now=ref + timedelta(days=20))
    assert thawed is not None
    assert thawed["status"] == "active"
    assert thawed["days_left"] == 10.0
    assert store.list_frozen_ideas() == []

    # Complete and verify collection progress counts
    store.mark_done(idea["id"], ref_now=ref + timedelta(days=21))
    assert store.outfit_collection_counts() == {"astro": 1}
