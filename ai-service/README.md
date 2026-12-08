# FarmLink AI service

FastAPI service for buyer recommendations, demand forecasting and image-based crop suggestions. The farmer-facing chat assistant runs on the local Ollama model configured in the Next.js server.

## Local AI assistant

FarmLink uses the already-installed `llama3.2:3b` model through Ollama. No paid AI API key is required.

Check that Ollama is running and that the model is installed:

~~~bash
ollama list
curl http://127.0.0.1:11434/api/tags
~~~

The assistant is available from the **Create a listing** page. Farmers can ask about listing preparation, buyer enquiries and general crop handling. They can also describe produce in plain text; the assistant extracts only supplied details into a draft that must be reviewed before applying to the listing form.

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
