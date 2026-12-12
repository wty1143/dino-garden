#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
PLUGIN_LINK="${HOME}/.gemini/config/plugins/dino-garden"

echo "🦖 Installing DinoGarden from ${ROOT_DIR}..."

cd "${ROOT_DIR}"

if [[ ! -d ".venv" ]]; then
  echo "→ Creating Python virtual environment (.venv)..."
  python3 -m venv .venv
fi

echo "→ Installing Python dependencies..."
.venv/bin/pip install -q --upgrade pip
.venv/bin/pip install -q -r requirements.txt

chmod +x "${ROOT_DIR}/bin/dino-garden-server"

mkdir -p "$(dirname "${PLUGIN_LINK}")"
ln -sfn "${ROOT_DIR}" "${PLUGIN_LINK}"

echo "✅ DinoGarden installed and linked at ${PLUGIN_LINK}"
echo ""
echo "Next steps:"
echo "  1. Ensure Google Cloud Desktop OAuth credentials exist at:"
echo "     ~/.config/gspread/credentials.json"
echo "     (or ~/.gemini/antigravity/plugin_data/dino-garden/client_secret.json)"
echo "  2. Open Antigravity → '+' side pane → DinoGarden → click '連結 Google Sheets'."
echo "     A dedicated sheet 'DinoGarden - My Ideas (<hostname>)' will be created for this machine."
echo "  3. Type /dino-garden in any conversation to capture ideas!"
