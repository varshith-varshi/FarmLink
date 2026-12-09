#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SERVICE_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PYTHON="${FARMLINK_PYTHON:-$SERVICE_DIR/.venv/bin/python}"
MODEL_DIR="${FARMLINK_SHRUTI_CACHE:-$HOME/.cache/farmlink/shruti-kannada}"

if [[ ! -x "$PYTHON" ]]; then
  echo "Python environment not found: $PYTHON" >&2
  echo "Create ai-service/.venv or set FARMLINK_PYTHON to your AI service Python." >&2
  exit 1
fi

if ! command -v ffmpeg >/dev/null 2>&1; then
  echo "FFmpeg is required. Install it before setting up Kannada voice input." >&2
  exit 1
fi

export CACTUS_TELEMETRY=0
export FARMLINK_SHRUTI_CACHE="$MODEL_DIR"
export FARMLINK_SHRUTI_MODEL_PATH="$MODEL_DIR/shruti-kannada.cact"
"$PYTHON" -m pip install --no-cache-dir "cactus-compute>=4.3,<5"

"$PYTHON" - "$MODEL_DIR" <<'PY'
import os
import sys
from pathlib import Path
from huggingface_hub import hf_hub_download

os.environ["CACTUS_TELEMETRY"] = "0"
target = Path(sys.argv[1]).expanduser()
target.mkdir(parents=True, exist_ok=True)

for filename in ("shruti-kannada.cact", "config.json"):
    path = hf_hub_download(
        repo_id="udgamlabs/shruti-kannada",
        filename=filename,
        local_dir=str(target),
    )
    print(f"{filename}: {Path(path).stat().st_size:,} bytes")
PY

"$PYTHON" - <<'PY'
import os
from pathlib import Path
os.environ["CACTUS_TELEMETRY"] = "0"
from cactus import Whistle

path = Path(os.environ.get("FARMLINK_SHRUTI_MODEL_PATH", Path.home() / ".cache" / "farmlink" / "shruti-kannada" / "shruti-kannada.cact"))
model = Whistle(str(path))
print("Shruti Kannada engine loaded successfully.")
PY

echo
echo "Kannada ASR setup complete."
echo "Restart the FarmLink AI service, then open /insights and choose ಕನ್ನಡ."
