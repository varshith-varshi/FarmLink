from __future__ import annotations

import importlib.util
import os
import re
import shutil
import subprocess
import tempfile
import threading
from pathlib import Path
from typing import Any

MAX_AUDIO_BYTES = 20 * 1024 * 1024
MAX_AUDIO_SECONDS = 300
MODEL_REPO = "udgamlabs/shruti-kannada"
MODEL_DIR = Path(
    os.getenv("FARMLINK_SHRUTI_CACHE", Path.home() / ".cache" / "farmlink" / "shruti-kannada")
).expanduser()
MODEL_PATH = Path(os.getenv("FARMLINK_SHRUTI_MODEL_PATH", MODEL_DIR / "shruti-kannada.cact")).expanduser()

os.environ.setdefault("CACTUS_TELEMETRY", "0")

_MODEL_LOCK = threading.RLock()
_MODEL: Any = None

# Bias recognition toward common FarmLink crops, units and nearby place names.
# The model remains free to return other words; these are hints, not a whitelist.
KEYWORDS = [
    "tomato", "ಮಾವು", "mango", "potato", "ಆಲೂಗಡ್ಡೆ", "onion", "ಈರುಳ್ಳಿ",
    "rice", "ಅಕ್ಕಿ", "wheat", "ಗೋಧಿ", "banana", "ಬಾಳೆಹಣ್ಣು", "chilli",
    "ಮೆಣಸಿನಕಾಯಿ", "coconut", "ತೆಂಗಿನಕಾಯಿ", "arecanut", "ಅಡಿಕೆ", "pepper",
    "ಕಾಳುಮೆಣಸು", "groundnut", "ಕಡಲೆಕಾಯಿ", "turmeric", "ಅರಿಶಿನ", "ginger",
    "ಶುಂಠಿ", "garlic", "ಬೆಳ್ಳುಳ್ಳಿ", "brinjal", "ಬದನೆಕಾಯಿ", "okra", "ಬೆಂಡೆಕಾಯಿ",
    "cauliflower", "ಹೂಕೋಸು", "cabbage", "ಎಲೆಕೋಸು", "papaya", "ಪಪ್ಪಾಯಿ",
    "kg", "ಕಿಲೋ", "quintal", "ಕ್ವಿಂಟಾಲ್", "tonne", "ಟನ್",
    "ಬೆಂಗಳೂರು", "Bengaluru", "ಕೋಲಾರ", "Kolar", "ಮೈಸೂರು", "Mysuru",
    "ಚಿಕ್ಕಬಳ್ಳಾಪುರ", "Chikkaballapur", "ತುಮಕೂರು", "Tumakuru", "ರಾಮನಗರ", "Ramanagara",
]


class ShrutiTranscriptionError(Exception):
    def __init__(self, message: str, status_code: int = 503):
        super().__init__(message)
        self.status_code = status_code


def shruti_health() -> dict[str, Any]:
    package_ready = importlib.util.find_spec("cactus") is not None
    model_ready = MODEL_PATH.is_file() and MODEL_PATH.stat().st_size > 10_000_000
    ffmpeg_ready = shutil.which("ffmpeg") is not None
    return {
        "ready": package_ready and model_ready and ffmpeg_ready,
        "provider": "shruti-kannada",
        "package_ready": package_ready,
        "model_ready": model_ready,
        "ffmpeg_ready": ffmpeg_ready,
        "model": MODEL_REPO,
        "model_size_mb": round(MODEL_PATH.stat().st_size / (1024 * 1024), 1) if model_ready else None,
        "languages": ["kn", "en", "kn-en"],
        "privacy": "Audio is processed locally. Cactus telemetry is disabled.",
    }


def _get_model():
    global _MODEL
    if _MODEL is not None:
        return _MODEL
    if not importlib.util.find_spec("cactus"):
        raise ShrutiTranscriptionError(
            "Kannada speech dependencies are missing. Run ai-service/setup-kannada-asr.sh."
        )
    if not MODEL_PATH.is_file():
        raise ShrutiTranscriptionError(
            "The Kannada speech model is missing. Run ai-service/setup-kannada-asr.sh."
        )

    with _MODEL_LOCK:
        if _MODEL is None:
            try:
                from cactus import Whistle
                _MODEL = Whistle(str(MODEL_PATH))
            except Exception as exc:
                raise ShrutiTranscriptionError(
                    f"The Kannada speech model could not be loaded ({type(exc).__name__})."
                ) from exc
    return _MODEL


def transcribe_kannada(audio: bytes, filename: str) -> dict[str, Any]:
    if not audio:
        raise ShrutiTranscriptionError("The recording is empty.", 422)
    if len(audio) > MAX_AUDIO_BYTES:
        raise ShrutiTranscriptionError("Audio must be 20 MB or smaller.", 413)
    if not shutil.which("ffmpeg"):
        raise ShrutiTranscriptionError("FFmpeg is required for Kannada audio transcription.")

    status = shruti_health()
    if not status["ready"]:
        raise ShrutiTranscriptionError(
            "Kannada speech recognition is not ready. Check the local Shruti model setup."
        )

    suffix = Path(filename or "recording.webm").suffix.lower()
    if suffix not in {".wav", ".mp3", ".m4a", ".mp4", ".webm", ".ogg", ".flac", ".aac", ".opus"}:
        suffix = ".webm"

    with tempfile.TemporaryDirectory(prefix="farmlink-shruti-") as directory:
        temp_dir = Path(directory)
        source = temp_dir / f"recording{suffix}"
        wav_file = temp_dir / "normalized-16khz.wav"
        source.write_bytes(audio)

        try:
            converted = subprocess.run(
                [
                    "ffmpeg", "-nostdin", "-hide_banner", "-loglevel", "error", "-y",
                    "-i", str(source), "-vn", "-ac", "1", "-ar", "16000",
                    "-t", str(MAX_AUDIO_SECONDS + 1), "-c:a", "pcm_s16le", str(wav_file),
                ],
                capture_output=True,
                check=False,
                timeout=90,
            )
        except subprocess.TimeoutExpired as exc:
            raise ShrutiTranscriptionError(
                "Audio conversion timed out. Try a shorter recording.", 504
            ) from exc

        if converted.returncode != 0 or not wav_file.is_file():
            raise ShrutiTranscriptionError(
                "The recording could not be decoded. Please record again.", 415
            )

        if shutil.which("ffprobe"):
            probe = subprocess.run(
                [
                    "ffprobe", "-v", "error", "-show_entries", "format=duration",
                    "-of", "default=noprint_wrappers=1:nokey=1", str(wav_file),
                ],
                capture_output=True,
                text=True,
                check=False,
                timeout=10,
            )
            try:
                duration = float(probe.stdout.strip())
            except ValueError:
                duration = 0
            if duration > MAX_AUDIO_SECONDS:
                raise ShrutiTranscriptionError("Recordings must be five minutes or shorter.", 413)
            if 0 < duration < 0.25:
                raise ShrutiTranscriptionError(
                    "The recording is too short. Speak for at least one second.", 422
                )

        try:
            with _MODEL_LOCK:
                result = _get_model().transcribe(
                    str(wav_file),
                    language="kn",
                    keywords=KEYWORDS,
                )
        except ShrutiTranscriptionError:
            raise
        except Exception as exc:
            raise ShrutiTranscriptionError(
                f"Kannada speech recognition failed ({type(exc).__name__}). Please try again."
            ) from exc

        transcript = re.sub(r"\\s+", " ", str(result.get("text", ""))).strip()
        if not transcript:
            raise ShrutiTranscriptionError(
                "No speech was recognized. Move closer to the microphone and try again.", 422
            )

        return {
            "transcription": transcript,
            "transcript": transcript,
            "language": "kn",
            "provider": "shruti-kannada",
            "model": MODEL_REPO,
            "decode_tps": result.get("decode_tps"),
            "translated_text": None,
            "translation_warning": None,
        }
