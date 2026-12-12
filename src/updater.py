from __future__ import annotations

import subprocess
import sys
from pathlib import Path
from typing import Any

from .store import PROJECT_ROOT


def _run_git(
    args: list[str], repo_dir: Path = PROJECT_ROOT, timeout: float = 5.0
) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        ["git", *args],
        cwd=str(repo_dir),
        capture_output=True,
        text=True,
        timeout=timeout,
        check=False,
    )


def get_short_head(repo_dir: Path = PROJECT_ROOT) -> str:
    if not (repo_dir / ".git").exists():
        return ""
    try:
        res = _run_git(["rev-parse", "--short", "HEAD"], repo_dir=repo_dir, timeout=2.0)
        return res.stdout.strip() if res.returncode == 0 else ""
    except Exception:
        return ""


def check_for_updates(repo_dir: Path = PROJECT_ROOT) -> dict[str, Any]:
    """Check whether the tracked GitHub upstream branch has newer commits."""
    if not (repo_dir / ".git").exists():
        return {"has_remote": False, "update_available": False, "reason": "not_a_git_repo"}

    try:
        upstream = _run_git(
            ["rev-parse", "--abbrev-ref", "--symbolic-full-name", "@{u}"],
            repo_dir=repo_dir,
            timeout=2.0,
        )
        if upstream.returncode != 0 or not upstream.stdout.strip():
            return {
                "has_remote": False,
                "update_available": False,
                "current_commit": get_short_head(repo_dir),
                "reason": "no_upstream",
            }
        upstream_ref = upstream.stdout.strip()

        fetch = _run_git(["fetch", "--quiet"], repo_dir=repo_dir, timeout=6.0)
        if fetch.returncode != 0:
            return {
                "has_remote": True,
                "update_available": False,
                "current_commit": get_short_head(repo_dir),
                "reason": "fetch_failed",
            }

        cur = _run_git(["rev-parse", "--short", "HEAD"], repo_dir=repo_dir, timeout=2.0).stdout.strip()
        rem = _run_git(["rev-parse", "--short", upstream_ref], repo_dir=repo_dir, timeout=2.0).stdout.strip()
        cnt_res = _run_git(["rev-list", "--count", f"HEAD..{upstream_ref}"], repo_dir=repo_dir, timeout=2.0)
        behind = int(cnt_res.stdout.strip() or "0") if cnt_res.returncode == 0 else 0

        msg = ""
        if behind > 0:
            msg_res = _run_git(["log", "-1", "--pretty=%s", upstream_ref], repo_dir=repo_dir, timeout=2.0)
            msg = msg_res.stdout.strip() if msg_res.returncode == 0 else ""

        dirty = bool(
            _run_git(["status", "--porcelain"], repo_dir=repo_dir, timeout=2.0).stdout.strip()
        )
        return {
            "has_remote": True,
            "upstream": upstream_ref,
            "current_commit": cur,
            "remote_commit": rem,
            "behind_count": behind,
            "latest_message": msg,
            "dirty": dirty,
            "update_available": behind > 0,
        }
    except subprocess.TimeoutExpired:
        return {
            "has_remote": True,
            "update_available": False,
            "current_commit": get_short_head(repo_dir),
            "reason": "timeout",
        }
    except Exception as exc:
        return {
            "has_remote": False,
            "update_available": False,
            "reason": f"error: {exc}",
        }


def apply_update(repo_dir: Path = PROJECT_ROOT) -> dict[str, Any]:
    """Fast-forward pull from GitHub upstream if working tree is clean."""
    status = check_for_updates(repo_dir=repo_dir)
    if not status.get("has_remote"):
        return {"ok": False, "error": "尚未設定 GitHub upstream 分支。"}
    if status.get("dirty"):
        return {
            "ok": False,
            "error": "本機有尚未提交的修改（開發中），為避免衝突已略過自動更新。",
        }
    if not status.get("update_available"):
        return {
            "ok": True,
            "updated": False,
            "current_commit": status.get("current_commit", ""),
            "message": "已經是最新版本！",
        }

    old_head = status.get("current_commit", "")
    pull = _run_git(["pull", "--ff-only"], repo_dir=repo_dir, timeout=15.0)
    if pull.returncode != 0:
        return {
            "ok": False,
            "error": f"git pull --ff-only 失敗：{pull.stderr.strip() or pull.stdout.strip()}",
        }

    new_head = get_short_head(repo_dir)

    # Auto-install Python requirements if requirements.txt changed
    pip_updated = False
    if old_head and new_head and old_head != new_head:
        diff = _run_git(
            ["diff", "--name-only", old_head, new_head],
            repo_dir=repo_dir,
            timeout=3.0,
        )
        changed_files = set(diff.stdout.splitlines())
        if "requirements.txt" in changed_files:
            pip_bin = repo_dir / ".venv" / "bin" / "pip"
            cmd = (
                [str(pip_bin), "install", "-q", "-r", "requirements.txt"]
                if pip_bin.exists()
                else [sys.executable, "-m", "pip", "install", "-q", "-r", "requirements.txt"]
            )
            pip_res = subprocess.run(
                cmd, cwd=str(repo_dir), capture_output=True, text=True, timeout=60.0, check=False
            )
            pip_updated = pip_res.returncode == 0

    return {
        "ok": True,
        "updated": True,
        "old_commit": old_head,
        "new_commit": new_head,
        "pip_updated": pip_updated,
        "message": f"已從 {old_head} 更新至 {new_head}！重開 DinoGarden 即可套用最新版本。",
    }
