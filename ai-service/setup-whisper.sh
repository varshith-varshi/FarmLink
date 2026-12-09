#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
CACHE_DIR="${FARMLINK_WHISPER_CACHE:-${HOME}/.cache/farmlink/whisper.cpp}"
JOBS="${FARMLINK_WHISPER_JOBS:-2}"

for tool in git cmake make c++ ffmpeg; do
  if ! command -v "$tool" >/dev/null 2>&1; then
    printf 'Missing required tool: %s\n' "$tool" >&2
    printf 'Install Git, CMake, a C++ compiler/build tools, and FFmpeg, then retry.\n' >&2
    exit 1
  fi
done

mkdir -p "$(dirname "$CACHE_DIR")"
if [[ ! -d "$CACHE_DIR/.git" ]]; then
  git clone --depth 1 https://github.com/ggml-org/whisper.cpp.git "$CACHE_DIR"
fi

cmake -S "$CACHE_DIR" -B "$CACHE_DIR/build" \
  -DCMAKE_BUILD_TYPE=Release \
  -DWHISPER_BUILD_TESTS=OFF \
  -DWHISPER_BUILD_EXAMPLES=ON
cmake --build "$CACHE_DIR/build" --config Release -j"$JOBS"

if [[ ! -s "$CACHE_DIR/models/ggml-tiny-q5_1.bin" ]]; then
  "$CACHE_DIR/models/download-ggml-model.sh" tiny-q5_1
fi

printf '\nWhisper.cpp is ready.\n'
printf 'Executable: %s\n' "$CACHE_DIR/build/bin/whisper-cli"
printf 'Model:      %s\n' "$CACHE_DIR/models/ggml-tiny-q5_1.bin"
printf 'Restart the FarmLink ai-service, then open /insights.\n'
