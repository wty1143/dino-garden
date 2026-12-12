from __future__ import annotations

import json
import os
from pathlib import Path
from typing import Any

from google.auth.transport.requests import Request
from google.oauth2.credentials import Credentials
from google_auth_oauthlib.flow import InstalledAppFlow
from googleapiclient.discovery import build

SCOPES = [
    "https://www.googleapis.com/auth/spreadsheets",
    "https://www.googleapis.com/auth/drive.file",
]

DEFAULT_GSPREAD_CREDS = Path.home() / ".config" / "gspread" / "credentials.json"


def find_credentials_file(data_dir: Path) -> Path | None:
    env_path = os.environ.get("DINOGARDEN_CLIENT_SECRET_PATH")
    candidates: list[Path] = []
    if env_path:
        candidates.append(Path(env_path).expanduser())
    candidates.extend(
        [
            data_dir / "client_secret.json",
            data_dir / "credentials.json",
            DEFAULT_GSPREAD_CREDS,
        ]
    )
    for path in candidates:
        if path.exists():
            return path
    return None


def get_token_path(data_dir: Path) -> Path:
    return data_dir / "token.json"


def load_credentials(data_dir: Path) -> Credentials | None:
    token_path = get_token_path(data_dir)
    if not token_path.exists():
        return None
    try:
        raw = json.loads(token_path.read_text(encoding="utf-8"))
        granted = set(raw.get("scopes", []))
        # Accept either spreadsheets+drive.file or spreadsheets-only tokens
        if "https://www.googleapis.com/auth/spreadsheets" not in granted:
            return None
        creds = Credentials.from_authorized_user_file(str(token_path), SCOPES)
        if creds and creds.expired and creds.refresh_token:
            creds.refresh(Request())
            token_path.write_text(creds.to_json(), encoding="utf-8")
        return creds if creds and creds.valid else None
    except Exception:
        return None


def get_auth_status(data_dir: Path) -> dict[str, Any]:
    creds_file = find_credentials_file(data_dir)
    creds = load_credentials(data_dir)
    return {
        "has_client_credentials": creds_file is not None,
        "client_credentials_path": str(creds_file) if creds_file else None,
        "authorized": creds is not None,
        "token_path": str(get_token_path(data_dir)),
    }


def run_interactive_auth(data_dir: Path) -> dict[str, Any]:
    """Run local browser OAuth flow once to authorize Google Sheets."""
    creds_file = find_credentials_file(data_dir)
    if not creds_file:
        return {
            "ok": False,
            "error": (
                "找不到 OAuth client_secret.json / credentials.json。"
                f"請將 Google OAuth Desktop 憑證放到 {data_dir / 'client_secret.json'}"
            ),
        }
    flow = InstalledAppFlow.from_client_secrets_file(str(creds_file), SCOPES)
    creds = flow.run_local_server(port=0, prompt="consent")
    token_path = get_token_path(data_dir)
    token_path.write_text(creds.to_json(), encoding="utf-8")
    return {"ok": True, "authorized": True}


def build_sheets_service(data_dir: Path):
    creds = load_credentials(data_dir)
    if not creds:
        return None
    return build("sheets", "v4", credentials=creds, cache_discovery=False)
