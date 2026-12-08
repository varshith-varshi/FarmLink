# FarmLink

FarmLink is an agricultural B2B marketplace connecting farmers and Farmer Producer Organizations (FPOs) with bulk buyers. Farmers publish available produce, buyers discover inventory and request quotations, and accepted quotations can be converted into confirmed orders.

## Product workflows

- Farmer/buyer registration, email verification, sign-in, password reset and role-aware workspaces.
- Farmer produce listing creation, editing, activation, pausing, sold status and deletion.
- Buyer marketplace filters and explainable AI recommendations based on crop, location, quantity, budget and listing metadata.
- Buyer quotation requests and farmer accept/reject decisions.
- Buyer confirmation of accepted quotations with a delivery location.
- Buyer/farmer notifications and order summaries.
- Local Llama-powered FarmLink AI chat assistant for farmer questions and reviewable produce-listing drafts.
- Image-based crop suggestions using a CLIP zero-shot image classifier.
- Crop-specific, quantity-unit-specific demand forecasting using a scikit-learn RandomForestRegressor when enough monthly quotation history is available.
- Farmer AI Price Advisor using real active Supabase listings, median-led pricing statistics, configurable recommendations and historical listing trends.
- Supabase PostgreSQL persistence and row-level security.

## AI service

FarmLink uses a private FastAPI service in ai-service/.

| Capability | Implementation |
|---|---|
| AI recommendations | Explainable multi-factor ranking of active listings |
| Machine-learning model | Random Forest regression trained on monthly quotation-volume history for one crop and unit |
| Crop recognition | CLIP zero-shot image classification (optional vision dependencies) |
| Farmer AI assistant | Local Ollama model (Llama 3.2 3B) for farming Q&A and structured listing drafts |
| Demand forecasting | Three-month forecast; transparent moving-average baseline when data is insufficient |
| AI Price Advisor | Live active-listing comparisons, median-led price analysis, competitive/premium/quick-sale suggestions and 30-day listing history |

The forecasting API uses a farmer's accepted and pending quotation quantities as a demand-intent proxy. It is not a forecast of completed sales. The crop model suggests crop identity only; it does not certify quality, grade or safety. AI outputs must be reviewed before use.

## AI Price Advisor

Farmers can open **AI Price Advisor** from their farmer dashboard or at `/price-advisor`. The authenticated `POST /api/price-advisor/analyze` route reads only the existing `public.produce_listings` table using the signed-in Supabase session and existing RLS policies. It compares active listings with positive available stock; no database table, migration or service-role key is required.

The advisor prefers exact crop, variety and grade matches in the same district, then expands to the same state when the local sample is too small. If the requested variety or grade has no matches, the result discloses the broader comparison. It calculates the median, average, range, quartiles, price distribution and proposed-price difference. Market classification uses configurable percentage thresholds. It withholds suggested prices and classification until at least three comparable listings are available.

Competitive, premium and quick-sale suggestions are indicative references derived from the observed listing median and configured adjustments. The explanation is deterministic and only uses calculated database statistics; it does not invent external mandi prices. Historical average and median trends use actual `created_at` values from the last 30 days and remain unavailable when there are too few records across multiple periods.

Example optional configuration in the root `.env.local`:

~~~env
PRICE_ADVISOR_MIN_COMPARABLES=3
PRICE_ADVISOR_COMPETITIVE_THRESHOLD_PCT=5
PRICE_ADVISOR_PREMIUM_UPLIFT_PCT=10
PRICE_ADVISOR_QUICK_SALE_DISCOUNT_PCT=5
PRICE_ADVISOR_HIGH_SUPPLY_COUNT=10
~~~

To run the price-engine tests:

~~~bash
npm run test:price-advisor
~~~

Price Advisor results represent active marketplace asking prices, not completed sale prices or guaranteed rates.

### External AGMARKNET reference

The advisor also retrieves current wholesale mandi reports from the AGMARKNET feed mirrored by India API, whose response carries the source attribution and retrieval metadata for the Government of India Current Daily Price of Various Commodities from Various Markets (Mandi) dataset on data.gov.in (resource ID 9ef84268-d588-465a-a308-a864a43d0070). No data.gov.in API key is required for this mirror. The external feed is fetched server-side, never from browser code.

The advisor queries the requested district first, then checks the state when the district has too few records or only broader crop-level matches. It uses at least three current mandi reports before classifying the proposed price or showing external suggestions. Variety and grade are matched where the source labels permit; when labels differ, the UI names the source-reported variety/grade and discloses that it relaxed those filters.

AGMARKNET reports minimum, maximum and modal wholesale prices in ₹/quintal. FarmLink converts all three to ₹/kg by dividing by 100, and uses the median of market modal prices as the primary external benchmark. It samples actual dated reports over the last 30 days for a trend and leaves gaps/empty states when the source has not reported a date. The live feed is a third-party mirror of the government dataset, may be delayed or unavailable, and is not a farmgate quote or a completed transaction. The government dataset is published under the Government Open Data License - India; attribution is shown in the advisor.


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

The local assistant requires Ollama running at 127.0.0.1:11434 with the llama3.2:3b model available (`ollama pull llama3.2:3b` when it is not already installed). It uses the local model and does not require a paid AI API key. The first response may be slower while the model loads. Keep the FastAPI service on a private interface or private network; do not expose it directly to the public internet.

### AI endpoints

- GET /health
- POST /recommendations
- POST /forecast
- POST /recognize-crop (multipart field: image)

The farmer chat assistant is provided separately by the local Ollama model through `/api/ai/assistant` in Next.js.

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
npm run test:price-advisor
~~~

AI service tests (after starting its virtual environment):

~~~bash
cd ai-service
.venv/bin/python -m unittest discover -s tests -v
~~~

Email verification and password-reset delivery must be enabled in the Supabase Auth provider settings. The web app does not require a Supabase service-role key.

### External AGMARKNET dataset

When a farmer analyses a price, FarmLink also queries daily AGMARKNET mandi reports for the selected commodity and district/state. The source dataset is published by the Ministry of Agriculture and Farmers Welfare on data.gov.in under the Government Open Data License - India. The source reports minimum, maximum and modal wholesale prices in rupees per quintal; FarmLink converts these values to ₹/kg by dividing by 100.

The current integration retrieves records through a third-party daily cached mirror at `api.dharun.dev`, not directly from an official data.gov.in API endpoint. The official resource API-details page currently says its API does not exist, while the dataset page continues to publish daily updates. FarmLink labels the mirror separately in the UI and shows the dataset source, licence, retrieval time and market report date. If the mirror is unavailable or its latest report is more than seven days old, the external section shows an unavailable/historical state and withholds current recommendations.

External mandi prices are shown separately from FarmLink marketplace asking prices. They are wholesale modal-price references, not completed transactions or guaranteed farmgate prices. Variety and grade are matched when the source contains compatible labels; otherwise the UI discloses when it has fallen back to crop-level reports.
