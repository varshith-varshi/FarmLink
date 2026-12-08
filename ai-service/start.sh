#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
if [ ! -f ".env" ] && [ -f ".env.example" ]; then cp .env.example .env; fi
if [ ! -x ".venv/bin/python" ]; then
  python3 -m venv .venv
fi
if ! .venv/bin/python -c "import fastapi, faster_whisper, sklearn, av" >/dev/null 2>&1; then
  .venv/bin/python -m pip install -r requirements.txt
fi
WHISPER_DEVICE="$(grep -E '^WHISPER_DEVICE=' .env | cut -d= -f2- || true)"
if [ "$WHISPER_DEVICE" = "cuda" ]; then
  CUDA_LIB_DIR="${WHISPER_CUDA_LIBRARY_PATH:-/usr/local/lib/ollama/cuda_v12}"
  if [ -d "$CUDA_LIB_DIR" ]; then
    export LD_LIBRARY_PATH="$CUDA_LIB_DIR:${LD_LIBRARY_PATH:-}"
  fi
fi
exec .venv/bin/python -m uvicorn main:app --host 127.0.0.1 --port 8000
