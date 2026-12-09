#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="/Users/nabeelvellakuttynaushad/thrissur-smart-traffic"
FRONTEND_DIR="$ROOT_DIR/frontend"
VENV_ACTIVATE="$ROOT_DIR/.venv/bin/activate"
LOG_DIR="$ROOT_DIR/logs"

mkdir -p "$LOG_DIR"
BACKEND_LOG="$LOG_DIR/backend.log"
FRONTEND_LOG="$LOG_DIR/frontend.log"

BACKEND_PID=""
FRONTEND_PID=""

cleanup() {
  echo ""
  echo "Stopping local servers..."
  if [[ -n "$FRONTEND_PID" ]] && kill -0 "$FRONTEND_PID" 2>/dev/null; then
    kill "$FRONTEND_PID" 2>/dev/null || true
  fi
  if [[ -n "$BACKEND_PID" ]] && kill -0 "$BACKEND_PID" 2>/dev/null; then
    kill "$BACKEND_PID" 2>/dev/null || true
  fi
  wait 2>/dev/null || true
  echo "Stopped."
}

trap cleanup EXIT INT TERM

if [[ ! -f "$VENV_ACTIVATE" ]]; then
  echo "Error: Virtualenv not found at $VENV_ACTIVATE" >&2
  exit 1
fi

# 1. Start FastAPI backend on :8000
cd "$ROOT_DIR"
# shellcheck disable=SC1090
source "$VENV_ACTIVATE"
PYTHONPATH=. uvicorn backend.main:app --host 127.0.0.1 --port 8000 --reload >"$BACKEND_LOG" 2>&1 &
BACKEND_PID=$!
echo "FastAPI started (PID $BACKEND_PID) -> http://127.0.0.1:8000 | log: $BACKEND_LOG"

# Wait for /health before starting frontend
for _ in $(seq 1 30); do
  if curl -fsS http://127.0.0.1:8000/health >/dev/null 2>&1; then
    echo "FastAPI /health check passed."
    break
  fi
  sleep 0.5
done

# 2. Start Vite frontend on :5173 (skip if already listening)
if curl -fsS http://127.0.0.1:5173 >/dev/null 2>&1; then
  echo "Vite already reachable at http://127.0.0.1:5173 (skipping duplicate launch)."
else
  cd "$FRONTEND_DIR"
  npm run dev -- --host 127.0.0.1 --port 5173 >"$FRONTEND_LOG" 2>&1 &
  FRONTEND_PID=$!
  echo "Vite started (PID $FRONTEND_PID) -> http://127.0.0.1:5173 | log: $FRONTEND_LOG"
fi

echo ""
echo "Servers running. Tail logs with:"
echo "  tail -f $BACKEND_LOG $FRONTEND_LOG"
echo "Press Ctrl+C to stop."

wait
