# FarmLink AI service

FastAPI service for recommendations, demand forecasting, multilingual voice transcription and image-based crop suggestions.

## Start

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

On first run, the startup script creates .venv, installs requirements.txt and copies .env.example to .env. Set FARMLINK_AI_SERVICE_TOKEN in .env to a long random value and put the same value in the Next.js root .env.local.

The service binds to 127.0.0.1:8000 by default. Keep it private and do not expose it directly to the public internet.

## Optional image model

Install the vision packages inside the service virtual environment:

~~~bash
.venv/bin/python -m pip install -r requirements-vision.txt
~~~

The Windows equivalent is:

~~~powershell
.\.venv\Scripts\python.exe -m pip install -r requirements-vision.txt
~~~

The first crop-recognition request downloads CLIP model weights. The first voice request downloads the Whisper base model.

## Endpoints

- GET /health
- POST /recommendations: explainable multi-factor ranking of current listings.
- POST /forecast: crop-and-unit-specific RandomForestRegressor when monthly history is sufficient; moving-average baseline otherwise.
- POST /transcribe: faster-whisper transcription plus extraction of listing fields.
- POST /recognize-crop: CLIP zero-shot crop suggestions.

The forecast uses quotation quantities as a demand-intent proxy, not verified sales. Image results suggest crop identity only, not quality grading. Farmers must review all AI-generated values before publishing.
