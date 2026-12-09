# FarmLink AI service

FastAPI service for buyer recommendations, demand forecasting and image-based crop suggestions. The farmer-facing chat assistant runs on the local Ollama model configured in the Next.js server.

## Local AI assistant

FarmLink uses the already-installed `llama3.2:3b` model through Ollama. No paid AI API key is required.

Check that Ollama is running and that the model is installed:

~~~bash
ollama list
curl http://127.0.0.1:11434/api/tags
~~~

The assistant is available from the **Create a listing** page and the dedicated **/insights** voice assistant. Farmers can ask about listing preparation, buyer enquiries and general crop handling. On /insights they can speak or type, collect all listing fields in a guided conversation, correct details in the preview, and explicitly confirm before publishing. Listings use the existing farmer listing API and marketplace schema.

The chat assistant uses the local Ollama model. The speech assistant uses browser Web Speech when the browser supports it. Firefox and other browsers without Web Speech use the MediaRecorder endpoint and the local Whisper.cpp model described below.

The model is not connected to live mandi prices, weather, inventory or buyer feeds. It must not be treated as certified agronomy advice.

## Start the supporting AI service

Linux:

~~~bash
cd ai-service
./start.sh
~~~

Windows PowerShell:

~~~powershell
cd ai-service
powershell -ExecutionPolicy Bypass -File .\start.ps1
~~~

This supporting service provides recommendations, forecasts and optional image-based crop suggestions. It binds to `127.0.0.1:8000`; keep it private.

## Kannada speech recognition

The Kannada selector uses a Kannada/English-specific local model (Shruti Kannada) instead of forcing the generic Whisper tiny model to decode Kannada. It is a 29.7 MB model and runs on the local machine through Cactus; Cactus telemetry is disabled. English and Hindi continue to use Whisper.cpp.

From the FarmLink repository run:

```bash
cd ai-service
./setup-kannada-asr.sh
```

The script installs `cactus-compute` in `ai-service/.venv` and downloads the model to `~/.cache/farmlink/shruti-kannada`. It does not download a large PyTorch/NeMo model. Restart the AI service after setup. The authenticated `/api/ai/voice-insights` health endpoint reports `shruti_kannada.ready: true` when the local model is ready.

Kannada audio is always routed through Shruti when Kannada is selected; FarmLink deliberately does not silently fall back to generic Whisper for Kannada. If the Kannada engine is unavailable, the UI receives a clear error and the farmer can type instead.

Model notes: Shruti is Apache-2.0 and supports Kannada mixed with English. Its publisher reports a 56.6% word-error rate on its mixed-language conversation test and 33.1% on read Kannada; accuracy is not perfect, especially for noisy audio, accents, names and numbers. Farmers should review the visible transcript before sending it to the listing assistant. See the [model card](https://huggingface.co/udgamlabs/shruti-kannada) for evaluation details.


## Local voice transcription (English, Hindi and Kannada)

The voice assistant uses the browser's Web Speech API where available. For Firefox and other browsers without Web Speech, FarmLink records audio with MediaRecorder and transcribes it locally using Whisper.cpp. The tiny multilingual quantized model is approximately 31 MB; model files and the compiled binary stay in the user's cache and are not committed to the repository.

Install Git, CMake, a C++ compiler/build tools and FFmpeg, then run:

~~~bash
cd ai-service
./setup-whisper.sh
~~~

The setup script builds the CPU executable under ~/.cache/farmlink/whisper.cpp and downloads tiny-q5_1. Restart the AI service after setup. The Next.js route checks speech readiness at /api/ai/voice-insights; the page only claims backend transcription is available when this health check succeeds.

The IndicConformer/IndicTrans2 pipeline remains an optional alternative for additional Indian languages. Its larger Python dependencies and gated Hugging Face model access are not required for the English, Hindi and Kannada Whisper.cpp fallback.

## Optional image model

Install the vision packages inside the service virtual environment:

~~~bash
.venv/bin/python -m pip install -r requirements-vision.txt
~~~

Windows equivalent:

~~~powershell
.\.venv\Scripts\python.exe -m pip install -r requirements-vision.txt
~~~

The first crop-recognition request downloads CLIP model weights. Image results suggest crop identity only; they do not certify quality or grade.

## Endpoints

- GET /health
- POST /recommendations: explainable multi-factor ranking of current listings.
- POST /forecast: crop-and-unit-specific RandomForestRegressor when monthly history is sufficient; moving-average baseline otherwise.
- POST /recognize-crop: CLIP zero-shot crop suggestions.

The forecast uses quotation quantities as a demand-intent proxy, not verified sales. Farmers must review AI suggestions before publishing.
