from __future__ import annotations

import os
import re
import tempfile
from typing import Any

from fastapi import Depends, FastAPI, File, Form, Header, HTTPException, UploadFile
from pydantic import BaseModel, Field
from dotenv import load_dotenv

load_dotenv()

app = FastAPI(title="FarmLink AI Service", version="1.0.0")
SERVICE_TOKEN = os.getenv("FARMLINK_AI_SERVICE_TOKEN", "")
MAX_UPLOAD_BYTES = 25 * 1024 * 1024
LANGUAGES = {
    "kn": "Kannada",
    "hi": "Hindi",
    "te": "Telugu",
    "en": "English",
}


def resolve_transcription_language(value: str | None) -> str | None:
    selected = (value or "auto").strip().lower()
    if selected in ("", "auto"):
        return None
    if selected not in LANGUAGES:
        raise HTTPException(
            status_code=422,
            detail="Choose Auto detect, Kannada, Hindi, Telugu or English.",
        )
    return selected


def transcript_script_matches_language(text: str, language: str) -> bool | None:
    script_ranges = {
        "kn": (0x0C80, 0x0CFF),
        "hi": (0x0900, 0x097F),
        "te": (0x0C00, 0x0C7F),
    }
    if language not in script_ranges:
        return None
    start, end = script_ranges[language]
    letters = [char for char in text if char.isalpha()]
    if not letters:
        return False
    matching = sum(start <= ord(char) <= end for char in letters)
    return matching / len(letters) >= 0.5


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


def parse_listing_text(text: str) -> dict[str, Any]:
    normalized = re.sub(r"\s+", " ", text).strip()
    lower = normalized.lower()
    crop = next((name for name in sorted(CROPS, key=len, reverse=True)
                 if re.search(rf"(?<![a-z]){re.escape(name)}(?:es|s)?(?![a-z])", lower)), None)
    quantity_match = re.search(
        r"(\d+(?:\.\d+)?)\s*(kilograms?|kgs?|kg|quintals?|qtl|tonnes?|tons?|mt)\b",
        lower,
    )
    unit_map = {
        "kilogram": "kg", "kilograms": "kg", "kgs": "kg", "kg": "kg",
        "quintal": "quintal", "quintals": "quintal", "qtl": "quintal",
        "tonne": "MT", "tonnes": "MT", "ton": "MT", "tons": "MT", "mt": "MT",
    }
    price_match = re.search(
        r"(?:₹|rs\.?|rupees?\s*)\s*(\d+(?:\.\d+)?)|"
        r"(\d+(?:\.\d+)?)\s*(?:rupees?|rs\.?|inr)\s*(?:per|/)",
        lower,
    )
    location_match = re.search(r"\b(?:in|at|from)\s+([a-z][a-z .-]{1,35}?)(?=\s+(?:at|for|price|grade|quality|available|and)\b|[,.]|$)", lower)
    result: dict[str, Any] = {
        "crop": crop,
        "quantity": float(quantity_match.group(1)) if quantity_match else None,
        "unit": unit_map.get(quantity_match.group(2).lower()) if quantity_match else None,
        "price_per_unit": float(next((v for v in price_match.groups() if v), 0)) if price_match else None,
        "location": location_match.group(1).strip().title() if location_match else None,
        "source_text": normalized,
    }
    return result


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


_whisper_model = None
_crop_model = None


def get_whisper_model():
    global _whisper_model
    if _whisper_model is None:
        try:
            from faster_whisper import WhisperModel
        except ImportError as exc:
            raise HTTPException(status_code=503, detail="Install ai-service/requirements.txt to enable Whisper transcription.") from exc
        device = os.getenv("WHISPER_DEVICE", "cpu")
        compute = os.getenv("WHISPER_COMPUTE_TYPE", "int8" if device == "cpu" else "float16")
        _whisper_model = WhisperModel(os.getenv("WHISPER_MODEL", "base"), device=device, compute_type=compute)
    return _whisper_model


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
    return {"status": "ok", "service": "farmlink-ai", "vision_model": "lazy-loaded", "whisper_model": "lazy-loaded"}


@app.post("/recommendations", dependencies=[Depends(verify_service_token)])
def recommendations(payload: RecommendationRequest):
    return {"recommendations": rank_listings(payload), "method": "explainable multi-factor ranking"}


@app.post("/forecast", dependencies=[Depends(verify_service_token)])
def forecast(payload: ForecastRequest):
    return forecast_demand(payload)


@app.post("/transcribe", dependencies=[Depends(verify_service_token)])
async def transcribe(
    audio: UploadFile = File(...),
    language: str = Form(default="auto"),
):
    selected_language = resolve_transcription_language(language)
    content = await audio.read()
    if not content or len(content) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=413, detail="Audio must be non-empty and no larger than 25 MB.")
    suffix = os.path.splitext(audio.filename or "recording.wav")[1] or ".wav"
    try:
        with tempfile.NamedTemporaryFile(suffix=suffix) as temp:
            temp.write(content)
            temp.flush()
            segments, info = get_whisper_model().transcribe(
                temp.name,
                language=selected_language,
                beam_size=int(os.getenv("WHISPER_BEAM_SIZE", "1")),
                vad_filter=True,
            )
            transcript = " ".join(segment.text.strip() for segment in segments).strip()
        if not transcript:
            raise HTTPException(status_code=422, detail="No speech could be detected.")
        output_language = selected_language or info.language
        script_matches = transcript_script_matches_language(transcript, output_language)
        warning = None
        if script_matches is False:
            warning = (
                f"The transcript does not look like {LANGUAGES.get(output_language, output_language)} script. "
                "Check the spoken language or record again more clearly."
            )
        return {
            "text": transcript,
            "language": info.language,
            "language_name": LANGUAGES.get(output_language, output_language),
            "language_probability": None if selected_language is not None else round(float(info.language_probability), 3),
            "language_forced": selected_language is not None,
            "script_matches_language": script_matches,
            "warning": warning,
            "listing": parse_listing_text(transcript) if script_matches is not False else {},
        }
    finally:
        await audio.close()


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
