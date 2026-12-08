# FarmLink

FarmLink is an agricultural B2B marketplace connecting farmers and Farmer Producer Organizations (FPOs) with bulk buyers. Farmers publish available produce, buyers discover inventory and request quotations, and accepted quotations can be converted into confirmed orders.

## Product workflows

- Farmer/buyer registration, email verification, sign-in, password reset and role-aware workspaces.
- Farmer produce listing creation, editing, activation, pausing, sold status and deletion.
- Buyer marketplace filters and explainable AI recommendations based on crop, location, quantity, budget and listing metadata.
- Buyer quotation requests and farmer accept/reject decisions.
- Buyer confirmation of accepted quotations with a delivery location.
- Buyer/farmer notifications and order summaries.
- AI-assisted listing creation from speech using Whisper, with automatic extraction of crop, quantity, unit, price and location.
- Image-based crop suggestions using a CLIP zero-shot image classifier.
- Crop-specific, quantity-unit-specific demand forecasting using a scikit-learn RandomForestRegressor when enough monthly quotation history is available.
- Supabase PostgreSQL persistence and row-level security.

## AI service

FarmLink uses a private FastAPI service in ai-service/.

| Capability | Implementation |
|---|---|
| AI recommendations | Explainable multi-factor ranking of active listings |
| Machine-learning model | Random Forest regression trained on monthly quotation-volume history for one crop and unit |
| Crop recognition | CLIP zero-shot image classification (optional vision dependencies) |
| Voice transcription | faster-whisper multilingual transcription (Kannada, Hindi, Telugu, English and other Whisper languages) |
| Demand forecasting | Three-month forecast; transparent moving-average baseline when data is insufficient |

The forecasting API uses a farmer's accepted and pending quotation quantities as a demand-intent proxy. It is not a forecast of completed sales. The crop model suggests crop identity only; it does not certify quality, grade or safety. AI outputs must be reviewed before use.

### Start the AI service

Run this service in its own terminal:

- Linux: enter the ai-service directory and run ./start.sh.
- Windows PowerShell: enter the ai-service directory and run powershell -ExecutionPolicy Bypass -File .\start.ps1.

On first run, the script creates a virtual environment, installs the base dependencies and copies .env.example to .env. Open ai-service/.env and set FARMLINK_AI_SERVICE_TOKEN to a long random secret. The service listens only on 127.0.0.1:8000 by default.

Set the same token in the root .env.local file:

~~~env
FARMLINK_AI_SERVICE_URL=http://127.0.0.1:8000
FARMLINK_AI_SERVICE_TOKEN=your-same-long-random-secret
~~~

To enable image recognition, install the optional vision dependencies inside the AI service virtual environment:

- Linux: .venv/bin/python -m pip install -r requirements-vision.txt
- Windows PowerShell: .\.venv\Scripts\python.exe -m pip install -r requirements-vision.txt

The first crop-recognition request downloads CLIP weights. The first voice-transcription request downloads the Whisper base model. Keep the AI service on a private interface or private network; do not expose it directly to the public internet.

### AI endpoints

- GET /health
- POST /recommendations
- POST /forecast
- POST /transcribe (multipart field: audio)
- POST /recognize-crop (multipart field: image)

## Run the Next.js application

1. Install Node.js 22 or a version supported by the installed Next.js release.
2. Install dependencies:

   ~~~bash
   npm ci
   ~~~

3. Copy the root .env.example to .env.local and set your Supabase project values:

   ~~~bash
   cp .env.example .env.local
   ~~~

   Keep FARMLINK_AI_SERVICE_TOKEN identical to the token in ai-service/.env. The legacy NEXT_PUBLIC_SUPABASE_ANON_KEY is accepted as a compatibility fallback. Never expose a Supabase service_role key in browser code or a NEXT_PUBLIC_ variable.

4. Apply all SQL migrations in supabase/migrations/ to Supabase in filename order.
5. In Supabase Auth URL Configuration, set the Site URL to your application origin and add <APP_ORIGIN>/auth/callback to Redirect URLs.
6. In a second terminal, start the Next.js application:

   ~~~bash
   npm run dev
   ~~~

7. Keep both services running and open http://localhost:3000.

## Validation

~~~bash
npm run lint
npx tsc --noEmit
npm run build
~~~

AI service tests (after starting its virtual environment):

~~~bash
cd ai-service
.venv/bin/python -m unittest discover -s tests -v
~~~

Email verification and password-reset delivery must be enabled in the Supabase Auth provider settings. The web app does not require a Supabase service-role key.
