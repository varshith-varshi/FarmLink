#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
if [ ! -f ".env" ] && [ -f ".env.example" ]; then cp .env.example .env; fi
if [ ! -x ".venv/bin/python" ]; then
  python3 -m venv .venv
fi
if ! .venv/bin/python -c "import fastapi, faster_whisper, sklearn" >/dev/null 2>&1; then
  .venv/bin/python -m pip install -r requirements.txt
fi
exec .venv/bin/python -m uvicorn main:app --host 127.0.0.1 --port 8000
