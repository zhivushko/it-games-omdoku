#!/usr/bin/env bash
set -e

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
export JWT_SECRET="${JWT_SECRET:-omskodoku-jwt-secret-2026}"

if [ ! -x "$ROOT_DIR/backend/.venv/bin/python" ]; then
  echo "[1/4] Creating Python virtual environment..."
  python3 -m venv "$ROOT_DIR/backend/.venv"
fi

echo "[2/4] Installing backend dependencies..."
"$ROOT_DIR/backend/.venv/bin/python" -m pip install -q -r "$ROOT_DIR/backend/requirements.txt"

if [ ! -d "$ROOT_DIR/frontend/node_modules" ]; then
  echo "[3/4] Installing frontend dependencies..."
  (cd "$ROOT_DIR/frontend" && (npm ci || npm install))
else
  echo "[3/4] Frontend dependencies already installed."
fi

echo "[4/4] Building production frontend..."
(cd "$ROOT_DIR/frontend" && npm run build)

echo "Starting Backend (http://localhost:8000)..."
(
  cd "$ROOT_DIR/backend"
  .venv/bin/python -m uvicorn app.main:app --host 0.0.0.0 --port 8000
) &
BACKEND_PID=$!

echo "Starting Frontend Preview (http://localhost:5173)..."
(
  cd "$ROOT_DIR/frontend"
  npm run preview -- --host 0.0.0.0 --port 5173
) &
FRONTEND_PID=$!

trap 'kill "$BACKEND_PID" "$FRONTEND_PID" 2>/dev/null || true' EXIT INT TERM
wait
