from __future__ import annotations

import subprocess
from pathlib import Path

from src.updater import apply_update, check_for_updates


def _git(cwd: Path, *args: str) -> str:
    res = subprocess.run(
        ["git", *args],
        cwd=str(cwd),
        capture_output=True,
        text=True,
        check=True,
    )
    return res.stdout.strip()


def test_updater_detects_and_applies_upstream_commit(tmp_path: Path):
    remote = tmp_path / "remote.git"
    dev_a = tmp_path / "dev_a"
    client_b = tmp_path / "client_b"

    remote.mkdir()
    _git(remote, "init", "--bare")

    _git(tmp_path, "clone", str(remote), str(dev_a))
    _git(dev_a, "config", "user.email", "test@example.com")
    _git(dev_a, "config", "user.name", "Test")
    (dev_a / "README.md").write_text("v1\n", encoding="utf-8")
    _git(dev_a, "add", "README.md")
    _git(dev_a, "commit", "-m", "initial")
    _git(dev_a, "push", "-u", "origin", "HEAD")

    _git(tmp_path, "clone", str(remote), str(client_b))
    assert check_for_updates(client_b)["update_available"] is False

    # Computer A pushes a new commit
    (dev_a / "README.md").write_text("v2\n", encoding="utf-8")
    _git(dev_a, "add", "README.md")
    _git(dev_a, "commit", "-m", "feat: new dino hat")
    _git(dev_a, "push")

    # Computer B detects 1 new commit
    info = check_for_updates(client_b)
    assert info["update_available"] is True
    assert info["behind_count"] == 1
    assert info["latest_message"] == "feat: new dino hat"

    # Dirty working tree refuses update safely
    (client_b / "README.md").write_text("local edit\n", encoding="utf-8")
    dirty_res = apply_update(client_b)
    assert dirty_res["ok"] is False

    # Clean working tree applies fast-forward update cleanly
    _git(client_b, "checkout", "--", "README.md")
    ok_res = apply_update(client_b)
    assert ok_res["ok"] is True
    assert ok_res["updated"] is True
    assert (client_b / "README.md").read_text(encoding="utf-8") == "v2\n"
    assert check_for_updates(client_b)["update_available"] is False
