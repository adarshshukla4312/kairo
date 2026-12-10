#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BACKEND_DIR="$ROOT_DIR/Kiaro/backend"
FRONTEND_DIR="$ROOT_DIR/Kiaro/frontend"

echo "[kairo-setup] Preparing Python backend environment..."
python3 -m venv "$BACKEND_DIR/.venv"
"$BACKEND_DIR/.venv/bin/python" -m pip install --upgrade pip
"$BACKEND_DIR/.venv/bin/pip" install -r "$BACKEND_DIR/requirements.txt"

mkdir -p "$BACKEND_DIR/trace_data" "$BACKEND_DIR/model_cache"
"$BACKEND_DIR/.venv/bin/python" "$BACKEND_DIR/scripts/fetch_model_cache.py" --dest "$BACKEND_DIR/model_cache" || true

echo "[kairo-setup] Installing and building React Control Room UI..."
cd "$FRONTEND_DIR"
npm ci
npm run build

echo "[kairo-setup] Setup complete."
