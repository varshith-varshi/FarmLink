from __future__ import annotations

import importlib.util
import os
import re
import shutil
import subprocess
import tempfile
import threading
import time
from pathlib import Path
from typing import Any

ASR_MODEL_ID = os.getenv("FARMLINK_INDICCONFORMER_MODEL", "ai4bharat/indic-conformer-600m-multilingual")
TRANSLATION_MODEL_ID = os.getenv("FARMLINK_INDICTRANS_MODEL", "ai4bharat/indictrans2-indic-en-dist-200M")
MAX_AUDIO_BYTES = 20 * 1024 * 1024
MAX_AUDIO_SECONDS = 300
CHUNK_SECONDS = 15
MAX_TRANSLATION_CHARS = 5000

# IndicConformer language IDs mapped to IndicTrans2's source-language tags.
LANGUAGES: dict[str, dict[str, str]] = {
    "as": {"name": "Assamese", "translation": "asm_Beng"},
    "bn": {"name": "Bengali", "translation": "ben_Beng"},
    "brx": {"name": "Bodo", "translation": "brx_Deva"},
    "doi": {"name": "Dogri", "translation": "doi_Deva"},
    "gu": {"name": "Gujarati", "translation": "guj_Gujr"},
    "hi": {"name": "Hindi", "translation": "hin_Deva"},
    "kn": {"name": "Kannada", "translation": "kan_Knda"},
    "ks": {"name": "Kashmiri", "translation": "kas_Arab"},
    "kok": {"name": "Konkani", "translation": "gom_Deva"},
    "mai": {"name": "Maithili", "translation": "mai_Deva"},
    "ml": {"name": "Malayalam", "translation": "mal_Mlym"},
    "mni": {"name": "Manipuri", "translation": "mni_Mtei"},
    "mr": {"name": "Marathi", "translation": "mar_Deva"},
    "ne": {"name": "Nepali", "translation": "npi_Deva"},
    "or": {"name": "Odia", "translation": "ory_Orya"},
    "pa": {"name": "Punjabi", "translation": "pan_Guru"},
    "sa": {"name": "Sanskrit", "translation": "san_Deva"},
    "sat": {"name": "Santali", "translation": "sat_Olck"},
    "sd": {"name": "Sindhi", "translation": "snd_Arab"},
    "ta": {"name": "Tamil", "translation": "tam_Taml"},
    "te": {"name": "Telugu", "translation": "tel_Telu"},
    "ur": {"name": "Urdu", "translation": "urd_Arab"},
}

_MODEL_LOCK = threading.RLock()
_ASR_MODEL: Any = None
_TRANSLATION_MODEL: Any = None
_TRANSLATION_TOKENIZER: Any = None
_TRANSLATION_PROCESSOR: Any = None
_LOADED_DEVICE: str | None = None


class SpeechPipelineError(Exception):
    def __init__(self, message: str, status_code: int = 503):
        super().__init__(message)
        self.status_code = status_code


def validate_language(language: str) -> dict[str, str]:
    normalized = (language or "").strip().lower()
    if normalized not in LANGUAGES:
        raise SpeechPipelineError("Choose one of the 22 languages supported by IndicConformer.", 422)
    return LANGUAGES[normalized]


def split_translation_text(text: str, max_chars: int = 350) -> list[str]:
    cleaned = re.sub(r"\\s+", " ", (text or "")).strip()
    if not cleaned:
        return []
    if len(cleaned) > MAX_TRANSLATION_CHARS:
        raise SpeechPipelineError("The transcript is too long to translate in one request. Use a shorter recording.", 413)

    sentences = re.split(r"(?<=[.!?।॥])\\s+", cleaned)
    chunks: list[str] = []
    current = ""
    for sentence in sentences:
        sentence = sentence.strip()
        if not sentence:
            continue
        while len(sentence) > max_chars:
            cut = sentence.rfind(" ", 0, max_chars + 1)
            cut = cut if cut > 0 else max_chars
            piece, sentence = sentence[:cut].strip(), sentence[cut:].strip()
            if current:
                chunks.append(current)
                current = ""
            if piece:
                chunks.append(piece)
        if not sentence:
            continue
        candidate = f"{current} {sentence}".strip()
        if len(candidate) > max_chars and current:
            chunks.append(current)
            current = sentence
        else:
            current = candidate
    if current:
        chunks.append(current)
    return chunks


def speech_health() -> dict[str, Any]:
    required = ("torch", "torchaudio", "transformers", "soundfile", "sentencepiece")
    missing = [package for package in required if importlib.util.find_spec(package) is None]
    toolkit_ready = importlib.util.find_spec("IndicTransToolkit") is not None
    token_ready = bool(os.getenv("HF_TOKEN") or os.getenv("HUGGINGFACE_HUB_TOKEN"))
    ffmpeg_ready = shutil.which("ffmpeg") is not None
    return {
        "service": "farmlink-indic-speech",
        "ready": not missing and toolkit_ready and ffmpeg_ready and token_ready,
        "missing_packages": missing + ([] if toolkit_ready else ["IndicTransToolkit"]),
        "ffmpeg_ready": ffmpeg_ready,
        "huggingface_token_configured": token_ready,
        "device": os.getenv("FARMLINK_SPEECH_DEVICE", "cpu"),
        "asr_model": ASR_MODEL_ID,
        "translation_model": TRANSLATION_MODEL_ID,
        "models_load_on_first_request": True,
        "note": "Both model repositories require Hugging Face access approval. Set HF_TOKEN after accepting their model conditions.",
    }


def _model_device(torch: Any) -> str:
    requested = os.getenv("FARMLINK_SPEECH_DEVICE", "cpu").strip().lower()
    if requested == "cuda" and torch.cuda.is_available():
        return "cuda"
    if requested not in {"cpu", "cuda"}:
        raise SpeechPipelineError("FARMLINK_SPEECH_DEVICE must be cpu or cuda.", 500)
    return "cpu"


def _hf_token() -> str | None:
    return os.getenv("HF_TOKEN") or os.getenv("HUGGINGFACE_HUB_TOKEN") or None


def _load_asr() -> tuple[Any, Any, str]:
    global _ASR_MODEL, _LOADED_DEVICE
    try:
        import torch
        from transformers import AutoModel
    except ImportError as exc:
        raise SpeechPipelineError("Speech dependencies are missing. Install ai-service/requirements-speech.txt and restart the AI service.") from exc

    if _ASR_MODEL is None:
        token = _hf_token()
        try:
            model = AutoModel.from_pretrained(ASR_MODEL_ID, trust_remote_code=True, token=token)
            device = _model_device(torch)
            model = model.to(device).eval()
            _ASR_MODEL = model
            _LOADED_DEVICE = device
        except Exception as exc:
            message = str(exc).lower()
            if "gated" in message or "401" in message or "403" in message or "access" in message:
                raise SpeechPipelineError(
                    "Hugging Face access is required for IndicConformer. Accept the model conditions, create a read token, and set HF_TOKEN for the AI service."
                ) from exc
            raise SpeechPipelineError(f"IndicConformer could not be loaded: {type(exc).__name__}. Check model access, disk space and network connectivity.") from exc
    return _ASR_MODEL, torch, _LOADED_DEVICE or _model_device(torch)


def _load_translation() -> tuple[Any, Any, Any, Any, str]:
    global _TRANSLATION_MODEL, _TRANSLATION_TOKENIZER, _TRANSLATION_PROCESSOR
    try:
        import torch
        from transformers import AutoModelForSeq2SeqLM, AutoTokenizer
        from IndicTransToolkit.processor import IndicProcessor
    except ImportError as exc:
        raise SpeechPipelineError("IndicTrans2 dependencies are missing. Install ai-service/requirements-speech.txt and restart the AI service.") from exc

    if _TRANSLATION_MODEL is None:
        token = _hf_token()
        try:
            tokenizer = AutoTokenizer.from_pretrained(TRANSLATION_MODEL_ID, trust_remote_code=True, token=token)
            model = AutoModelForSeq2SeqLM.from_pretrained(
                TRANSLATION_MODEL_ID,
                trust_remote_code=True,
                token=token,
            )
            device = _LOADED_DEVICE or _model_device(torch)
            model = model.to(device).eval()
            _TRANSLATION_TOKENIZER = tokenizer
            _TRANSLATION_MODEL = model
            _TRANSLATION_PROCESSOR = IndicProcessor(inference=True)
        except Exception as exc:
            message = str(exc).lower()
            if "gated" in message or "401" in message or "403" in message or "access" in message:
                raise SpeechPipelineError(
                    "Hugging Face access is required for IndicTrans2. Accept the model conditions and ensure HF_TOKEN has read access."
                ) from exc
            raise SpeechPipelineError(f"IndicTrans2 could not be loaded: {type(exc).__name__}. Check model access, disk space and network connectivity.") from exc
    return _TRANSLATION_MODEL, _TRANSLATION_TOKENIZER, _TRANSLATION_PROCESSOR, torch, _LOADED_DEVICE or _model_device(torch)


def _decode_audio(audio: bytes, filename: str) -> tuple[Any, float]:
    if not audio:
        raise SpeechPipelineError("The uploaded audio file is empty.", 422)
    if len(audio) > MAX_AUDIO_BYTES:
        raise SpeechPipelineError("Audio must be 20 MB or smaller.", 413)
    if not shutil.which("ffmpeg"):
        raise SpeechPipelineError("FFmpeg is required to decode browser audio. Install ffmpeg on the machine running the AI service.")
    suffix = Path(filename or "recording.webm").suffix.lower()
    if suffix not in {".wav", ".mp3", ".m4a", ".mp4", ".webm", ".ogg", ".flac", ".aac", ".opus"}:
        suffix = ".audio"

    try:
        import numpy as np
        import soundfile as sf
        import torch
    except ImportError as exc:
        raise SpeechPipelineError("Audio dependencies are missing. Install ai-service/requirements-speech.txt.") from exc

    with tempfile.TemporaryDirectory(prefix="farmlink-audio-") as directory:
        source = Path(directory) / f"upload{suffix}"
        target = Path(directory) / "normalized.wav"
        source.write_bytes(audio)
        try:
            result = subprocess.run(
                [
                    "ffmpeg", "-nostdin", "-hide_banner", "-loglevel", "error", "-y",
                    "-i", str(source), "-vn", "-ac", "1", "-ar", "16000",
                    "-t", str(MAX_AUDIO_SECONDS + 1), "-c:a", "pcm_s16le", str(target),
                ],
                capture_output=True,
                check=False,
                timeout=90,
            )
        except subprocess.TimeoutExpired as exc:
            raise SpeechPipelineError("Audio conversion timed out. Try a shorter recording.", 422) from exc
        if result.returncode != 0 or not target.exists():
            raise SpeechPipelineError("The audio file could not be decoded. Try WAV, MP3, M4A, OGG, FLAC or WebM audio.", 415)
        samples, sample_rate = sf.read(str(target), dtype="float32", always_2d=False)
        if samples.ndim == 2:
            samples = samples.mean(axis=1)
        if sample_rate != 16000:
            raise SpeechPipelineError("Audio normalization failed; expected a 16 kHz signal.", 500)
        duration = len(samples) / sample_rate
        if duration < 0.25:
            raise SpeechPipelineError("The recording is too short. Record at least a second of speech.", 422)
        if duration > MAX_AUDIO_SECONDS:
            raise SpeechPipelineError("Audio must be five minutes or shorter.", 413)
        waveform = torch.from_numpy(np.asarray(samples, dtype=np.float32).copy()).unsqueeze(0)
        return waveform, duration


def _normalize_transcription(value: Any) -> str:
    if isinstance(value, (list, tuple)):
        value = value[0] if value else ""
    if isinstance(value, dict):
        value = value.get("text") or value.get("transcription") or ""
    if hasattr(value, "text"):
        value = value.text
    return re.sub(r"\\s+", " ", str(value or "")).strip()


def _transcribe(waveform: Any, language: str, duration: float) -> str:
    model, torch, _ = _load_asr()
    texts: list[str] = []
    samples_per_chunk = CHUNK_SECONDS * 16000
    with torch.inference_mode():
        for start in range(0, waveform.shape[-1], samples_per_chunk):
            chunk = waveform[:, start : start + samples_per_chunk]
            if chunk.numel() == 0:
                continue
            result = model(chunk, language, "ctc")
            text = _normalize_transcription(result)
            if text:
                texts.append(text)
    transcript = re.sub(r"\\s+", " ", " ".join(texts)).strip()
    if not transcript:
        raise SpeechPipelineError("No speech was recognized. Check the selected language and audio quality.", 422)
    return transcript


def _translate_to_english(text: str, language: str) -> str:
    chunks = split_translation_text(text)
    if not chunks:
        return ""
    model, tokenizer, processor, torch, device = _load_translation()
    translations: list[str] = []
    with torch.inference_mode():
        for chunk in chunks:
            prepared = processor.preprocess_batch([chunk], src_lang=language, tgt_lang="eng_Latn")
            inputs = tokenizer(
                prepared,
                truncation=True,
                max_length=256,
                padding="longest",
                return_tensors="pt",
                return_attention_mask=True,
            ).to(device)
            generated = model.generate(
                **inputs,
                use_cache=True,
                min_length=0,
                max_length=256,
                num_beams=4,
                num_return_sequences=1,
            )
            decoded = tokenizer.batch_decode(
                generated,
                skip_special_tokens=True,
                clean_up_tokenization_spaces=True,
            )
            translations.extend(processor.postprocess_batch(decoded, lang="eng_Latn"))
    return " ".join(item.strip() for item in translations if item and item.strip()).strip()


def transcribe_and_translate(audio: bytes, filename: str, language: str) -> dict[str, Any]:
    language_info = validate_language(language)
    started = time.monotonic()
    with _MODEL_LOCK:
        waveform, duration = _decode_audio(audio, filename)
        transcript = _transcribe(waveform, language, duration)
        translation: str | None = None
        translation_error: str | None = None
        try:
            translation = _translate_to_english(transcript, language_info["translation"])
        except SpeechPipelineError as exc:
            # Preserve the ASR result if translation weights or dependencies are not ready.
            translation_error = str(exc)
        elapsed = round(time.monotonic() - started, 2)
        return {
            "transcript": transcript,
            "translation": translation,
            "translation_error": translation_error,
            "language": language,
            "language_name": language_info["name"],
            "duration_seconds": round(duration, 2),
            "processing_seconds": elapsed,
            "models": {"asr": ASR_MODEL_ID, "translation": TRANSLATION_MODEL_ID if translation else None},
            "storage": "Audio is processed in memory and temporary files are removed after processing; recordings are not saved by this service.",
        }
