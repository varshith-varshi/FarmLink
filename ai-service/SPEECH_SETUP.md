# FarmLink voice transcription

## Recommended lightweight setup

The dedicated /insights assistant uses browser Web Speech where supported. In Firefox and other browsers without Web Speech, it records through MediaRecorder and calls the local Whisper.cpp fallback. This avoids the large IndicConformer/IndicTrans2 downloads and does not require a Hugging Face account.

Requirements: Git, CMake, a C++ compiler/build tools, and FFmpeg. On Ubuntu/Debian, install these using your machine's package manager if they are missing. Then run from the FarmLink repository:

~~~bash
cd ai-service
./setup-whisper.sh
~~~

The script builds a CPU-only executable and downloads the multilingual tiny-q5_1 model (about 31 MB) into ~/.cache/farmlink/whisper.cpp, outside the repository. Restart the AI service after setup:

~~~bash
cd ai-service
.venv/bin/uvicorn main:app --host 127.0.0.1 --port 8000
~~~

The local Whisper fallback supports English (en), Hindi (hi) and Kannada (kn). Recordings are converted to mono 16 kHz audio and processed on the local machine. They are not saved as permanent FarmLink files. To use a different cache path, set FARMLINK_WHISPER_CACHE to the Whisper.cpp repository directory before starting the service.

Check readiness through the authenticated Next.js endpoint /api/ai/voice-insights. A successful health response includes provider "whisper.cpp" and whisper_cpp.ready true. The service never reports a transcript on a failed recognition request; the page leaves an explicit error and supports text input.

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


## Optional IndicConformer / IndicTrans2 pipeline

The larger regional-language speech pipeline below is retained as an optional alternative. It is not required for the default English, Hindi and Kannada voice flow.

FarmLink's AI Insights page can take a farmer's spoken field note, transcribe it with AI4Bharat IndicConformer, translate it into English with AI4Bharat IndicTrans2, and ask the existing FarmLink assistant to prepare cautious agricultural next steps.

## Model repositories

- ASR: `ai4bharat/indic-conformer-600m-multilingual`
- Indic-to-English translation: `ai4bharat/indictrans2-indic-en-dist-200M`

Both repositories require a Hugging Face account and acceptance of their access conditions. Accept the conditions on both model pages, create a Hugging Face read token, and place it in the FarmLink root `.env.local`:

```dotenv
HF_TOKEN=hf_your_read_token
FARMLINK_SPEECH_DEVICE=cpu
```

Do not commit this token. The AI service loads the root `.env.local` for local development. The model weights are downloaded lazily on the first request and cached by Hugging Face.

## Install speech dependencies

From the FarmLink project root:

```bash
sudo apt-get update
sudo apt-get install -y ffmpeg
cd ai-service
source .venv/bin/activate
python -m pip install --upgrade pip
python -m pip install torch torchaudio --index-url https://download.pytorch.org/whl/cpu
python -m pip install -r requirements-speech.txt
```

Use a PyTorch/torchaudio pair matching your platform if you intentionally want CUDA inference. The default is CPU because many developer laptops have limited VRAM and FarmLink's local LLM may already occupy the GPU. Do not change to CUDA unless enough VRAM is available; set `FARMLINK_SPEECH_DEVICE=cuda` only after checking the device.

## Start the AI service

In a terminal from `FarmLink/ai-service`:

```bash
source .venv/bin/activate
uvicorn main:app --host 127.0.0.1 --port 8000
```

Keep the service running while using FarmLink. The Next.js route forwards authenticated farmer requests to this local service and supplies the private service token. Do not expose port 8000 to the public internet.

## Runtime behaviour and safeguards

- Accepts browser recordings and WAV, MP3, M4A, OGG, FLAC, AAC or WebM uploads.
- Maximum upload: 20 MB; maximum duration: five minutes.
- Converts audio to mono 16 kHz PCM before ASR.
- Splits speech into 15-second windows to avoid feeding long recordings as a single inference.
- Uses the selected IndicConformer language code and the matching IndicTrans2 script/language tag.
- Translation is split into bounded text segments. If translation weights are unavailable, the API preserves the transcript and returns an explicit translation warning.
- Audio is held in memory and temporary files; this service does not store recordings or write them to the listings database.
- Models are lazy-loaded once per process and reused. Inference is serialized to avoid concurrent requests exhausting system memory.
- The client also applies a five-minute recording stop and does not send the audio until the farmer clicks **Generate voice insights**.

The assistant's follow-up is advisory. It must not be treated as a disease diagnosis, pesticide prescription, market quote or guaranteed agronomic recommendation. Confirm names, quantities, dates and crop details against the original audio.

## Notes

IndicConformer covers 22 scheduled Indian languages and is MIT-licensed. IndicTrans2 provides Indic-to-English translation for these languages and is also MIT-licensed. AI4Bharat's IndicConformer model card currently notes that Indic-Transcribe is a newer alternative with better transcription quality; this integration retains IndicConformer because it was explicitly selected for this FarmLink feature.
