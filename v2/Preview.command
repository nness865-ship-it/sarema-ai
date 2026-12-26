#!/bin/bash
# Double-click: opens SaReMa Studio in your browser with live reload.
# Changes to the code show up instantly. Close this window to stop.
cd "$(dirname "$0")" || exit 1
echo "== SaReMa Studio preview =="
if ! command -v npm >/dev/null 2>&1; then
  echo "Node.js isn't installed. Get it from https://nodejs.org (LTS), then double-click this again."
  read -n 1 -s -r -p "Press any key to close."; exit 1
fi
[ -d public/samples ] || cp -R ../frontend/public/samples public/
[ -d node_modules ] || npm install || { read -n 1 -s -r -p "npm install failed. Press any key."; exit 1; }

# The analysis engine (Analyse, Learn, Guru), if the Python setup is there.
ENGINE_PID=""
if [ -x ../backend/venv/bin/python ]; then
  (cd ../backend && ./venv/bin/python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 >/tmp/sarema-engine.log 2>&1) &
  ENGINE_PID=$!
  echo "Analysis engine starting on port 8000 (log: /tmp/sarema-engine.log)"
else
  echo "No ../backend/venv found: practice tools work, Analyse/Learn/Guru won't."
fi
trap '[ -n "$ENGINE_PID" ] && kill $ENGINE_PID 2>/dev/null' EXIT

echo "Opening http://localhost:5199 ..."
npx vite --port 5199 --open
