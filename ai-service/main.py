from __future__ import annotations

import os
from pathlib import Path
from typing import Any

from fastapi import Depends, FastAPI, File, Form, Header, HTTPException, UploadFile
from pydantic import BaseModel, Field
from dotenv import load_dotenv
from starlette.concurrency import run_in_threadpool

from speech import MAX_AUDIO_BYTES, SpeechPipelineError, speech_health, transcribe_and_translate
from whisper_cpp import WhisperTranscriptionError, transcribe_with_whisper_cpp, whisper_health
from shruti_kannada import ShrutiTranscriptionError, shruti_health, transcribe_kannada

load_dotenv()
load_dotenv(Path(__file__).resolve().parents[1] / ".env.local")

app = FastAPI(title="FarmLink AI Service", version="1.0.0")
SERVICE_TOKEN = os.getenv("FARMLINK_AI_SERVICE_TOKEN", "")
CROPS = [
    "mango", "tomato", "potato", "onion", "rice", "wheat", "banana", "apple",
    "orange", "grapes", "chilli", "green chilli", "coconut", "coffee",
    "arecanut", "pepper", "beans", "maize", "corn", "sugarcane", "groundnut",
    "turmeric", "ginger", "garlic", "brinjal", "okra", "cauliflower",
    "cabbage", "papaya", "pineapple", "watermelon", "pomegranate",
]


def verify_service_token(authorization: str | None = Header(default=None)) -> None:
    if not SERVICE_TOKEN:
        raise HTTPException(status_code=503, detail="Set FARMLINK_AI_SERVICE_TOKEN in ai-service/.env before using AI endpoints.")
    if authorization != f"Bearer {SERVICE_TOKEN}":
        raise HTTPException(status_code=401, detail="AI service authentication failed.")


class Listing(BaseModel):
    id: str
    crop: str
    variety: str | None = None
    quality_grade: str | None = None
    quantity: float = 0
    unit: str = "kg"
    price_per_unit: float = 0
    location: str = ""
    farmer: dict[str, Any] | None = None


class RecommendationRequest(BaseModel):
    listings: list[Listing] = Field(default_factory=list)
    crop: str | None = None
    location: str | None = None
    quantity: float | None = None
    unit: str | None = None
    max_price: float | None = None


class Observation(BaseModel):
    period: str
    demand: float = Field(ge=0)


class ForecastRequest(BaseModel):
    crop: str
    unit: str = "MT"
    observations: list[Observation] = Field(default_factory=list)
    horizon: int = Field(default=3, ge=1, le=6)


def rank_listings(payload: RecommendationRequest) -> list[dict[str, Any]]:
    ranked: list[dict[str, Any]] = []
    wanted_crop = (payload.crop or "").strip().lower()
    wanted_location = (payload.location or "").strip().lower()
    for item in payload.listings:
        score = 0.0
        reasons: list[str] = []
        crop = item.crop.lower()
        location = item.location.lower()
        if wanted_crop:
            if crop == wanted_crop:
                score += 50
                reasons.append("Exact crop match")
            elif wanted_crop in crop or crop in wanted_crop:
                score += 28
                reasons.append("Related crop match")
        if wanted_location and wanted_location in location:
            score += 25
            reasons.append("Matches your preferred location")
        same_unit = not payload.unit or item.unit.lower() == payload.unit.lower()
        if payload.quantity and same_unit and item.quantity >= payload.quantity:
            score += 12
            reasons.append("Enough quantity is available in the requested unit")
        elif payload.quantity and same_unit:
            score += max(0, 12 * item.quantity / max(payload.quantity, 1))
        elif payload.quantity:
            reasons.append("Quantity unit differs; verify unit conversion")
        if payload.max_price and same_unit and item.price_per_unit <= payload.max_price:
            score += 10
            reasons.append("Within your target price and unit")
        elif payload.max_price and same_unit and item.price_per_unit > 0:
            score += max(0, 10 * payload.max_price / item.price_per_unit)
        elif payload.max_price and not same_unit:
            reasons.append("Price unit differs; verify unit conversion")
        if item.quality_grade:
            score += 3
            reasons.append(f"Quality grade listed: {item.quality_grade}")
        if not reasons:
            reasons.append("Available active produce listing")
        ranked.append({
            **item.model_dump(),
            "match_score": round(min(score, 100), 1),
            "reasons": reasons[:4],
        })
    return sorted(ranked, key=lambda row: row["match_score"], reverse=True)


def forecast_demand(payload: ForecastRequest) -> dict[str, Any]:
    observations = sorted(payload.observations, key=lambda x: x.period)
    if not observations:
        raise HTTPException(status_code=422, detail="At least one monthly observation is required.")
    values = [float(item.demand) for item in observations]
    last_year, last_month = map(int, observations[-1].period.split("-"))
    output: list[dict[str, Any]] = []
    model_name = "Three-month moving-average baseline"
    trained = False
    if len(values) >= 8:
        try:
            from sklearn.ensemble import RandomForestRegressor
            import numpy as np

            def features(index: int, history: list[float], month: int) -> list[float]:
                lag1 = history[-1] if history else 0.0
                lag2 = history[-2] if len(history) > 1 else lag1
                return [index, np.sin(2 * np.pi * month / 12), np.cos(2 * np.pi * month / 12), lag1, lag2]

            x_train = [
                features(i, values[:i], int(observations[i].period.split("-")[1]))
                for i in range(2, len(values))
            ]
            y_train = values[2:]
            if len(y_train) >= 6 and sum(value > 0 for value in values) >= 6:
                model = RandomForestRegressor(n_estimators=120, max_depth=4, random_state=42)
                model.fit(x_train, y_train)
                history = values.copy()
                for step in range(1, payload.horizon + 1):
                    month_index = last_month + step
                    year = last_year + (month_index - 1) // 12
                    month = ((month_index - 1) % 12) + 1
                    predicted = max(0.0, float(model.predict([features(len(values) + step - 1, history, month)])[0]))
                    history.append(predicted)
                    output.append({"period": f"{year:04d}-{month:02d}", "predicted_demand": round(predicted, 2)})
                model_name = "RandomForestRegressor"
                trained = True
        except ImportError:
            pass
    if not trained:
        baseline = sum(values[-3:]) / min(3, len(values))
        for step in range(1, payload.horizon + 1):
            month_index = last_month + step
            year = last_year + (month_index - 1) // 12
            month = ((month_index - 1) % 12) + 1
            output.append({"period": f"{year:04d}-{month:02d}", "predicted_demand": round(max(0, baseline), 2)})
    return {
        "crop": payload.crop,
        "unit": payload.unit,
        "model": model_name,
        "machine_learning": trained,
        "history_points": len(values),
        "forecast": output,
        "note": ("Trained on the supplied monthly history. This is an indicative forecast, not a guaranteed demand estimate."
                 if trained else "Not enough history to train a reliable model. Showing a simple three-month baseline instead."),
    }


_crop_model = None


def get_crop_model():
    global _crop_model
    if _crop_model is None:
        try:
            from transformers import pipeline
        except ImportError as exc:
            raise HTTPException(status_code=503, detail="Install ai-service/requirements-vision.txt to enable image recognition.") from exc
        _crop_model = pipeline("zero-shot-image-classification", model=os.getenv("CROP_MODEL", "openai/clip-vit-base-patch32"))
    return _crop_model


@app.get("/health")
def health():
    return {"status": "ok", "service": "farmlink-ai", "assistant_model": os.getenv("FARMLINK_OLLAMA_MODEL", "llama3.2:3b"), "vision_model": "lazy-loaded"}


@app.post("/recommendations", dependencies=[Depends(verify_service_token)])
def recommendations(payload: RecommendationRequest):
    return {"recommendations": rank_listings(payload), "method": "explainable multi-factor ranking"}


@app.post("/forecast", dependencies=[Depends(verify_service_token)])
def forecast(payload: ForecastRequest):
    return forecast_demand(payload)


@app.get("/speech-health", dependencies=[Depends(verify_service_token)])
def speech_status():
    indic = speech_health()
    whisper = whisper_health()
    indic_ready = bool(indic.get("ready"))
    whisper_ready = bool(whisper.get("ready"))
    shruti = shruti_health()
    shruti_ready = bool(shruti.get("ready"))
    providers = []
    if shruti_ready:
        providers.append("shruti-kannada")
    if whisper_ready:
        providers.append("whisper.cpp")
    if indic_ready:
        providers.append("indicconformer")
    return {
        **indic,
        "service": "farmlink-speech",
        "ready": bool(providers),
        "provider": providers[0] if providers else None,
        "providers": providers,
        "languages": (
            (["kn"] if shruti_ready else [])
            + (["en", "hi"] if whisper_ready else [])
            + (sorted(LANGUAGES.keys()) if indic_ready else [])
        ),
        "note": (
            "Kannada uses the local Shruti Kannada model; English and Hindi use local Whisper.cpp."
            if shruti_ready and whisper_ready
            else "Kannada speech recognition is not ready. Run ai-service/setup-kannada-asr.sh."
            if not shruti_ready
            else indic.get("note")
        ),
        "indicconformer_ready": indic_ready,
        "whisper_cpp": whisper,
        "shruti_kannada": shruti,
    }


@app.post("/transcribe", dependencies=[Depends(verify_service_token)])
async def transcribe_audio(
    audio: UploadFile = File(...),
    language: str = Form(...),
):
    content = await audio.read(MAX_AUDIO_BYTES + 1)
    if not content:
        raise HTTPException(status_code=422, detail="Upload a non-empty audio recording.")
    if len(content) > MAX_AUDIO_BYTES:
        raise HTTPException(status_code=413, detail="Audio must be 20 MB or smaller.")
    content_type = (audio.content_type or "").lower()
    if content_type and not (content_type.startswith("audio/") or content_type in {"application/octet-stream", "video/webm"}):
        raise HTTPException(status_code=415, detail="Upload an audio file such as WAV, MP3, M4A, OGG, FLAC or WebM.")
    try:
        selected_language = language.strip().lower()
        whisper = whisper_health()
        shruti = shruti_health()
        if selected_language == "kn":
            if not shruti.get("ready"):
                raise HTTPException(
                    status_code=503,
                    detail="Kannada speech recognition is not ready. Run ai-service/setup-kannada-asr.sh and restart the AI service.",
                )
            return await run_in_threadpool(
                transcribe_kannada,
                content,
                audio.filename or "recording.webm",
            )
        if whisper.get("ready") and selected_language in {"en", "hi"}:
            return await run_in_threadpool(
                transcribe_with_whisper_cpp,
                content,
                audio.filename or "recording.webm",
                selected_language,
            )
        if selected_language == "en":
            raise HTTPException(
                status_code=503,
                detail="English transcription needs the local Whisper provider. Complete the lightweight Whisper setup and restart ai-service.",
            )
        return await run_in_threadpool(
            transcribe_and_translate,
            content,
            audio.filename or "recording.webm",
            selected_language,
        )
    except ShrutiTranscriptionError as exc:
        raise HTTPException(status_code=exc.status_code, detail=str(exc)) from exc
    except WhisperTranscriptionError as exc:
        raise HTTPException(status_code=exc.status_code, detail=str(exc)) from exc
    except SpeechPipelineError as exc:
        raise HTTPException(status_code=exc.status_code, detail=str(exc)) from exc


@app.post("/recognize-crop", dependencies=[Depends(verify_service_token)])
async def recognize_crop(image: UploadFile = File(...)):
    content = await image.read()
    if not content or len(content) > 10 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="Image must be non-empty and no larger than 10 MB.")
    try:
        from PIL import Image
        from io import BytesIO
        picture = Image.open(BytesIO(content)).convert("RGB")
    except Exception as exc:
        raise HTTPException(status_code=415, detail="Upload a valid JPEG, PNG, or WebP image.") from exc
    labels = [f"a photo of {crop}" for crop in CROPS]
    predictions = get_crop_model()(picture, candidate_labels=labels)
    cleaned = [{"crop": item["label"].replace("a photo of ", ""), "confidence": round(float(item["score"]), 4)} for item in predictions[:5]]
    return {
        "predictions": cleaned,
        "top_prediction": cleaned[0] if cleaned else None,
        "model": os.getenv("CROP_MODEL", "openai/clip-vit-base-patch32"),
        "disclaimer": "Visual predictions are suggestions only. Confirm the crop before publishing; this model does not certify quality or grade.",
    }
