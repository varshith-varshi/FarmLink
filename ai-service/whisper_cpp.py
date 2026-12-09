from __future__ import annotations

import os
import shutil
import subprocess
import tempfile
from pathlib import Path

MAX_AUDIO_BYTES = 20 * 1024 * 1024
MAX_AUDIO_SECONDS = 300
SUPPORTED_LANGUAGES = {"en", "hi", "kn"}

CACHE_DIR = Path(os.getenv("FARMLINK_WHISPER_CACHE", Path.home() / ".cache" / "farmlink" / "whisper.cpp"))
WHISPER_BINARY = Path(os.getenv("FARMLINK_WHISPER_CLI", CACHE_DIR / "build" / "bin" / "whisper-cli"))
WHISPER_MODEL = Path(os.getenv("FARMLINK_WHISPER_MODEL_PATH", CACHE_DIR / "models" / "ggml-tiny-q5_1.bin"))


class WhisperTranscriptionError(Exception):
    def __init__(self, message: str, status_code: int = 503):
        super().__init__(message)
        self.status_code = status_code


def whisper_health() -> dict[str, object]:
    binary_ready = WHISPER_BINARY.is_file() and os.access(WHISPER_BINARY, os.X_OK)
    model_ready = WHISPER_MODEL.is_file() and WHISPER_MODEL.stat().st_size > 1_000_000
    ffmpeg_ready = shutil.which("ffmpeg") is not None
    return {
        "ready": binary_ready and model_ready and ffmpeg_ready,
        "provider": "whisper.cpp",
        "binary_ready": binary_ready,
        "model_ready": model_ready,
        "ffmpeg_ready": ffmpeg_ready,
        "model": "tiny-q5_1 multilingual",
        "languages": sorted(SUPPORTED_LANGUAGES),
    }


def transcribe_with_whisper_cpp(audio: bytes, filename: str, language: str) -> dict[str, object]:
    selected_language = (language or "").strip().lower()
    if selected_language not in SUPPORTED_LANGUAGES:
        raise WhisperTranscriptionError("Choose English, Hindi or Kannada for voice input.", 422)
    if not audio:
        raise WhisperTranscriptionError("The uploaded recording is empty.", 422)
    if len(audio) > MAX_AUDIO_BYTES:
        raise WhisperTranscriptionError("Audio must be 20 MB or smaller.", 413)

    status = whisper_health()
    if not status["ready"]:
        raise WhisperTranscriptionError(
            "Local speech transcription is not configured. Check the Whisper model, executable and FFmpeg setup."
        )

    suffix = Path(filename or "recording.webm").suffix.lower()
    if suffix not in {".wav", ".mp3", ".m4a", ".mp4", ".webm", ".ogg", ".flac", ".aac", ".opus"}:
        suffix = ".webm"

    with tempfile.TemporaryDirectory(prefix="farmlink-whisper-") as directory:
        temp_dir = Path(directory)
        source = temp_dir / f"recording{suffix}"
        wav_file = temp_dir / "normalized.wav"
        output_prefix = temp_dir / "transcript"
        output_file = temp_dir / "transcript.txt"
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
            raise WhisperTranscriptionError("Audio conversion timed out. Try a shorter recording.", 504) from exc

        if converted.returncode != 0 or not wav_file.is_file():
            raise WhisperTranscriptionError(
                "The recording could not be decoded. Try recording again or use WAV, MP3, M4A or WebM audio.",
                415,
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
                raise WhisperTranscriptionError("Recordings must be five minutes or shorter.", 413)
            if 0 < duration < 0.25:
                raise WhisperTranscriptionError("The recording is too short. Speak for at least one second.", 422)

        threads = max(1, min(4, os.cpu_count() or 1))
        command = [
            str(WHISPER_BINARY),
            "-m", str(WHISPER_MODEL),
            "-f", str(wav_file),
            "-l", selected_language,
            "-t", str(threads),
            "-nt",
            "-np",
            "-otxt",
            "-of", str(output_prefix),
        ]
        try:
            result = subprocess.run(
                command,
                capture_output=True,
                text=True,
                check=False,
                timeout=MAX_AUDIO_SECONDS,
            )
        except subprocess.TimeoutExpired as exc:
            raise WhisperTranscriptionError("Speech recognition timed out. Try a shorter recording.", 504) from exc

        if result.returncode != 0:
            detail = (result.stderr or result.stdout or "").strip().splitlines()
            safe_detail = detail[-1][:240] if detail else "Whisper could not process the recording."
            raise WhisperTranscriptionError(safe_detail, 503)
        if not output_file.is_file():
            raise WhisperTranscriptionError("Speech recognition did not return a transcript. Try again.", 502)

        transcript = " ".join(output_file.read_text(encoding="utf-8", errors="replace").split()).strip()
        if not transcript:
            raise WhisperTranscriptionError("No speech was recognized. Move closer to the microphone and try again.", 422)

        return {
            "transcription": transcript,
            "transcript": transcript,
            "language": selected_language,
            "provider": "whisper.cpp",
            "translated_text": None,
            "translation_warning": None,
        }
