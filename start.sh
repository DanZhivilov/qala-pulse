#!/usr/bin/env bash
# One-step launch of the working version (macOS / Linux): prepares Python, loads .env,
# starts the server and opens the workspace in the browser. Ctrl+C stops it.
set -euo pipefail
cd "$(dirname "$0")"
URL='http://127.0.0.1:8765/workspace/'

python=''
for candidate in python3.13 python3.12 python3.11 python3; do
  if command -v "$candidate" >/dev/null 2>&1 && "$candidate" -c 'import sys; sys.exit(sys.version_info < (3, 11))'; then
    python=$candidate; break
  fi
done
if [ -z "$python" ]; then
  echo 'Нужен Python 3.11 или новее: https://www.python.org/downloads/ — установите и запустите снова.'
  exit 1
fi

if [ ! -x .venv/bin/python ]; then
  echo 'Первый запуск: устанавливаю зависимости (1–2 минуты)…'
  "$python" -m venv .venv
  .venv/bin/python -m pip install --quiet --disable-pip-version-check -r requirements.txt
fi

[ -f .env ] || cp .env.example .env
set -a; . ./.env; set +a

open_browser() { (command -v open >/dev/null && open "$URL") || (command -v xdg-open >/dev/null && xdg-open "$URL") || true; }

if curl -s -m 2 http://127.0.0.1:8765/api/health >/dev/null 2>&1; then
  echo "Сервер уже запущен: $URL"; open_browser; exit 0
fi

.venv/bin/python backend/app.py &
server=$!
trap 'kill "$server" 2>/dev/null; exit 0' INT TERM
for _ in $(seq 1 60); do
  curl -s -m 2 http://127.0.0.1:8765/api/health >/dev/null 2>&1 && break
  kill -0 "$server" 2>/dev/null || { echo 'Сервер не запустился — смотрите сообщение выше.'; exit 1; }
  sleep 0.5
done
echo
echo "Qala Pulse работает: $URL"
echo 'Вход: admin / demo-2026. Не закрывайте это окно — Ctrl+C останавливает сервер.'
open_browser
wait "$server"
