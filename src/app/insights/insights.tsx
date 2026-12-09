"use client";

import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Mic, Send, Square, Volume2, VolumeX } from "lucide-react";
import { saveDemoListing } from "@/lib/demo-store";

type ListingDraft = {
  crop: string;
  variety: string;
  quality_grade: string;
  quantity: string;
  unit: string;
  price_per_unit: string;
  location: string;
  description: string;
  cultivation_method: string;
  harvest_date: string;
  packaging: string;
  shelf_life_days: string;
  available_from: string;
  available_until: string;
};

type Message = { id: string; role: "assistant" | "farmer"; text: string };
type RecognitionEvent = { results: ArrayLike<ArrayLike<{ transcript: string }>> };
type Recognition = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  start: () => void;
  stop: () => void;
  onresult: ((event: RecognitionEvent) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
};
type RecognitionConstructor = new () => Recognition;
type RecordingMode = "browser" | "backend" | null;

const emptyDraft: ListingDraft = {
  crop: "",
  variety: "",
  quality_grade: "",
  quantity: "",
  unit: "",
  price_per_unit: "",
  location: "",
  description: "",
  cultivation_method: "",
  harvest_date: "",
  packaging: "",
  shelf_life_days: "",
  available_from: "",
  available_until: "",
};

const languages = [
  { code: "en-IN", name: "English" },
  { code: "kn-IN", name: "ಕನ್ನಡ" },
  { code: "hi-IN", name: "हिन्दी" },
];

const labels: Array<[keyof ListingDraft, string]> = [
  ["crop", "Crop"],
  ["variety", "Variety"],
  ["quality_grade", "Quality grade"],
  ["quantity", "Quantity"],
  ["unit", "Unit"],
  ["price_per_unit", "Price per unit (₹)"],
  ["location", "Location"],
  ["description", "Description"],
  ["cultivation_method", "Cultivation method"],
  ["harvest_date", "Harvest date"],
  ["packaging", "Packaging"],
  ["shelf_life_days", "Shelf life (days)"],
  ["available_from", "Available from"],
  ["available_until", "Available until (optional)"],
];

const kannadaLabels: Record<keyof ListingDraft, string> = {
  crop: "ಬೆಳೆ",
  variety: "ತಳಿ",
  quality_grade: "ಗುಣಮಟ್ಟದ ಗ್ರೇಡ್",
  quantity: "ಪ್ರಮಾಣ",
  unit: "ಅಳತೆಯ ಘಟಕ",
  price_per_unit: "ಪ್ರತಿ ಘಟಕದ ಬೆಲೆ (₹)",
  location: "ಸ್ಥಳ",
  description: "ವಿವರಣೆ",
  cultivation_method: "ಕೃಷಿ ವಿಧಾನ",
  harvest_date: "ಕೊಯ್ಲಿನ ದಿನಾಂಕ",
  packaging: "ಪ್ಯಾಕಿಂಗ್",
  shelf_life_days: "ತಾಜಾತನ ಇರುವ ದಿನಗಳು",
  available_from: "ಲಭ್ಯವಿರುವ ದಿನಾಂಕ",
  available_until: "ಲಭ್ಯವಿರುವ ಕೊನೆಯ ದಿನಾಂಕ (ಐಚ್ಛಿಕ)",
};

function welcomeMessage(language: string): string {
  if (language === "kn-IN") return "ನಮಸ್ಕಾರ! ಫಾರ್ಮ್‌ಲಿಂಕ್‌ಗೆ ಸ್ವಾಗತ. ಯಾವ ಬೆಳೆಯನ್ನು ಮಾರಾಟ ಮಾಡಲು ಬಯಸುತ್ತೀರಿ?";
  if (language === "hi-IN") return "नमस्ते! फार्मलिंक में आपका स्वागत है। आप कौन-सी फसल बेचना चाहते हैं?";
  return "Hello! I’m the FarmLink voice assistant. Tell me what you would like to sell, and I’ll prepare the listing with you.";
}

function findVoice(voices: SpeechSynthesisVoice[], language: string): SpeechSynthesisVoice | null {
  const exact = language.toLowerCase();
  const prefix = language.slice(0, 2).toLowerCase();
  return voices.find((voice) => voice.lang.toLowerCase() === exact)
    ?? voices.find((voice) => voice.lang.toLowerCase().startsWith(prefix))
    ?? null;
}

function waitForVoice(language: string): Promise<SpeechSynthesisVoice | null> {
  const synthesis = window.speechSynthesis;
  const immediate = findVoice(synthesis.getVoices(), language);
  if (immediate) return Promise.resolve(immediate);

  return new Promise((resolve) => {
    let finished = false;
    const finish = () => {
      if (finished) return;
      const voice = findVoice(synthesis.getVoices(), language);
      if (voice || Date.now() >= deadline) {
        finished = true;
        window.clearTimeout(timer);
        synthesis.removeEventListener("voiceschanged", onVoicesChanged);
        resolve(voice);
      }
    };
    const deadline = Date.now() + 1200;
    const onVoicesChanged = () => finish();
    const timer = window.setTimeout(finish, 1250);
    synthesis.addEventListener("voiceschanged", onVoicesChanged);
  });
}

function getRecognitionConstructor(): RecognitionConstructor | null {
  const candidate = window as Window & {
    SpeechRecognition?: RecognitionConstructor;
    webkitSpeechRecognition?: RecognitionConstructor;
  };
  return candidate.SpeechRecognition ?? candidate.webkitSpeechRecognition ?? null;
}

function cleanDraft(input: Partial<ListingDraft> | null | undefined): Partial<ListingDraft> {
  if (!input) return {};
  const next: Partial<ListingDraft> = {};
  for (const key of Object.keys(emptyDraft) as Array<keyof ListingDraft>) {
    const value = input[key];
    if (value !== null && value !== undefined && String(value).trim()) {
      next[key] = String(value);
    }
  }
  return next;
}

function microphoneError(error: unknown): string {
  if (error instanceof DOMException) {
    if (error.name === "NotAllowedError" || error.name === "SecurityError") {
      return "Microphone permission was denied. Allow microphone access in your browser settings and try again.";
    }
    if (error.name === "NotFoundError" || error.name === "DevicesNotFoundError") {
      return "No microphone was found. Connect a microphone or type your answer instead.";
    }
    if (error.name === "NotReadableError") {
      return "The microphone is being used by another application. Close that application and try again.";
    }
  }
  return error instanceof Error ? error.message : "The microphone could not be started. You can type your answer instead.";
}

export function FarmerInsights() {
  const [messages, setMessages] = useState<Message[]>([
    { id: "welcome", role: "assistant", text: welcomeMessage("en-IN") },
  ]);
  const [draft, setDraft] = useState<ListingDraft>(emptyDraft);
  const [text, setText] = useState("");
  const [language, setLanguage] = useState("en-IN");
  const [listening, setListening] = useState(false);
  const [recordingMode, setRecordingMode] = useState<RecordingMode>(null);
  const [processing, setProcessing] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [backendSpeechReady, setBackendSpeechReady] = useState(false);
  const [kannadaSpeechReady, setKannadaSpeechReady] = useState(false);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(false);
  const [published, setPublished] = useState(false);

  const recognition = useRef<Recognition | null>(null);
  const mediaRecorder = useRef<MediaRecorder | null>(null);
  const mediaStream = useRef<MediaStream | null>(null);
  const audioChunks = useRef<Blob[]>([]);
  const recordingModeRef = useRef<RecordingMode>(null);
  const chatEnd = useRef<HTMLDivElement>(null);

  useEffect(() => {
    chatEnd.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [messages, processing]);

  useEffect(() => {
    let active = true;
    fetch("/api/ai/voice-insights", { cache: "no-store", credentials: "same-origin" })
      .then(async (response) => (response.ok ? response.json() : null))
      .then((body) => {
        if (active) {
          setBackendSpeechReady(Boolean(body?.ready));
          setKannadaSpeechReady(Boolean(body?.shruti_kannada?.ready));
        }
      })
      .catch(() => {
        if (active) setBackendSpeechReady(false);
      });
    return () => {
      active = false;
      recognition.current?.stop();
      if (mediaRecorder.current?.state === "recording") mediaRecorder.current.stop();
      mediaStream.current?.getTracks().forEach((track) => track.stop());
      window.speechSynthesis?.cancel();
    };
  }, []);

  const localizedLabels = useMemo<Array<[keyof ListingDraft, string]>>(
    () => language === "kn-IN"
      ? labels.map(([key]) => [key, kannadaLabels[key]] as [keyof ListingDraft, string])
      : labels,
    [language],
  );

  const missing = useMemo(
    () => localizedLabels
      .filter(([key]) => key !== "available_until" && !draft[key].trim())
      .map(([, label]) => label),
    [draft, localizedLabels],
  );
  const ready = missing.length === 0;

  function addMessage(role: Message["role"], value: string) {
    setMessages((current) => [
      ...current,
      { id: `${Date.now()}-${Math.random()}`, role, text: value },
    ]);
  }

  async function speak(value: string) {
    if (!voiceEnabled || !("speechSynthesis" in window)) return;
    const synthesis = window.speechSynthesis;
    synthesis.cancel();
    const voice = await waitForVoice(language);
    if (!voice) {
      setSpeaking(false);
      if (language === "kn-IN") {
        setError("ಈ ಸಾಧನದಲ್ಲಿ ಕನ್ನಡ ಧ್ವನಿ ಲಭ್ಯವಿಲ್ಲ. ಉತ್ತರವನ್ನು ಪರದೆಯಲ್ಲಿ ಓದಬಹುದು.");
      }
      return;
    }
    const utterance = new SpeechSynthesisUtterance(value.slice(0, 500));
    utterance.lang = voice.lang;
    utterance.voice = voice;
    utterance.onstart = () => setSpeaking(true);
    utterance.onend = () => setSpeaking(false);
    utterance.onerror = () => {
      setSpeaking(false);
      if (language === "kn-IN") setError("ಕನ್ನಡ ಧ್ವನಿ ಪ್ಲೇ ಆಗಲಿಲ್ಲ. ಉತ್ತರವನ್ನು ಪರದೆಯಲ್ಲಿ ಓದಬಹುದು.");
    };
    synthesis.speak(utterance);
  }

  async function transcribeRecordedAudio(recorder: MediaRecorder) {
    setListening(false);
    setProcessing(true);
    recordingModeRef.current = null;
    setRecordingMode(null);
    mediaStream.current?.getTracks().forEach((track) => track.stop());
    mediaStream.current = null;

    try {
      const type = recorder.mimeType || "audio/webm";
      const audio = new Blob(audioChunks.current, { type });
      audioChunks.current = [];
      if (audio.size < 1) throw new Error("No audio was recorded. Please try again.");

      const extension = type.includes("mp4") ? "mp4" : type.includes("ogg") ? "ogg" : "webm";
      const form = new FormData();
      form.append("audio", audio, `farmlink-recording.${extension}`);
      form.append("language", language.slice(0, 2));

      const response = await fetch("/api/ai/voice-insights", {
        method: "POST",
        body: form,
        credentials: "same-origin",
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "FarmLink could not transcribe this recording.");

      const transcript = String(body.transcription ?? body.transcript ?? body.text ?? "").trim();
      if (!transcript) throw new Error("No speech was recognized. Try speaking closer to the microphone.");
      setText(transcript);
      setError("");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Audio transcription failed. You can type your answer instead.");
    } finally {
      setProcessing(false);
    }
  }

  async function startBackendRecording() {
    if (!backendSpeechReady || (language === "kn" && !kannadaSpeechReady)) {
      setError(language === "kn"
        ? "ಕನ್ನಡ speech model ಸಿದ್ಧವಾಗಿಲ್ಲ. ai-service/setup-kannada-asr.sh ಚಲಾಯಿಸಿ AI service ಮರುಪ್ರಾರಂಭಿಸಿ, ಅಥವಾ ಈಗ ಉತ್ತರವನ್ನು ಟೈಪ್ ಮಾಡಿ."
        : "This browser does not support live speech recognition, and local voice transcription is not ready. Use Chrome or Edge, or type your answer below.");
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setError(language === "kn-IN"
        ? "ಈ ಬ್ರೌಸರ್‌ನಲ್ಲಿ ಧ್ವನಿ ರೆಕಾರ್ಡಿಂಗ್ ಲಭ್ಯವಿಲ್ಲ. ದಯವಿಟ್ಟು ಉತ್ತರವನ್ನು ಟೈಪ್ ಮಾಡಿ."
        : "Audio recording is not supported by this browser. Please type your answer instead.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeTypes = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"];
      const mimeType = mimeTypes.find((type) => MediaRecorder.isTypeSupported(type));
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      mediaStream.current = stream;
      mediaRecorder.current = recorder;
      audioChunks.current = [];
      recordingModeRef.current = "backend";
      setRecordingMode("backend");

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) audioChunks.current.push(event.data);
      };
      recorder.onerror = () => {
        setError(language === "kn-IN"
          ? "ಮೈಕ್ರೋಫೋನ್ ರೆಕಾರ್ಡಿಂಗ್ ವಿಫಲವಾಗಿದೆ. ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ ಅಥವಾ ಉತ್ತರ ಟೈಪ್ ಮಾಡಿ."
          : "The microphone recording failed. Please try again or type your answer.");
        if (recorder.state === "recording") recorder.stop();
      };
      recorder.onstop = () => void transcribeRecordedAudio(recorder);
      recorder.start(300);
      setListening(true);
    } catch (caught) {
      mediaStream.current?.getTracks().forEach((track) => track.stop());
      mediaStream.current = null;
      recordingModeRef.current = null;
      setRecordingMode(null);
      setListening(false);
      setError(microphoneError(caught));
    }
  }

  async function startListening() {
    setError("");
    window.speechSynthesis?.cancel();
    setSpeaking(false);

    const RecognitionApi = getRecognitionConstructor();
    // Kannada always uses the Kannada-specific local recognizer. Browser Web Speech
    // often routes Kannada through a generic provider and can return the wrong script.
    if (language === "kn" || !RecognitionApi) {
      await startBackendRecording();
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setError("Microphone access is unavailable in this browser. Please type your answer.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((track) => track.stop());

      const instance = new RecognitionApi();
      recognition.current = instance;
      instance.continuous = true;
      instance.interimResults = true;
      instance.lang = language;
      instance.onresult = (event) => {
        let transcript = "";
        for (let index = 0; index < event.results.length; index += 1) {
          transcript += event.results[index][0]?.transcript ?? "";
        }
        setText(transcript.trim());
      };
      instance.onerror = (event) => {
        setListening(false);
        setRecordingMode(null);
        setError(
          event.error === "not-allowed"
            ? "Microphone permission was denied. Allow access and try again."
            : event.error === "no-speech"
              ? "No speech was detected. Please try again."
              : `Speech recognition failed (${event.error}). You can type your answer instead.`,
        );
      };
      instance.onend = () => {
        setListening(false);
        setRecordingMode(null);
        recordingModeRef.current = null;
      };
      instance.start();
      recordingModeRef.current = "browser";
      setRecordingMode("browser");
      setListening(true);
    } catch (caught) {
      setError(microphoneError(caught));
    }
  }

  function stopListening() {
    if (recordingModeRef.current === "backend") {
      const recorder = mediaRecorder.current;
      if (recorder?.state === "recording") recorder.stop();
      else {
        mediaStream.current?.getTracks().forEach((track) => track.stop());
        mediaStream.current = null;
        setListening(false);
      }
      return;
    }
    try {
      recognition.current?.stop();
    } catch {
      // The browser may already have stopped recognition.
    }
    setListening(false);
    setRecordingMode(null);
    recordingModeRef.current = null;
  }

  async function send(event?: FormEvent) {
    event?.preventDefault();
    const message = text.trim();
    if (!message || processing || listening) return;

    stopListening();
    setText("");
    setError("");
    addMessage("farmer", message);
    setProcessing(true);

    try {
      const response = await fetch("/api/ai/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          message,
          conversation: messages.map(({ role, text: content }) => ({ role, content })),
          listing_draft: draft,
          mode: "listing_assistant",
          language: language.slice(0, 2),
        }),
        signal: AbortSignal.timeout(80_000),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "FarmLink AI could not respond.");

      if (body.listing_draft) {
        setDraft((current) => ({ ...current, ...cleanDraft(body.listing_draft) }));
      }
      const reply = String(body.reply ?? "I can help you prepare your listing.");
      addMessage("assistant", reply);
      speak(reply);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "FarmLink AI could not respond.");
    } finally {
      setProcessing(false);
    }
  }

  async function publish() {
    if (!ready || processing || published) return;
    setProcessing(true);
    setError("");

    try {
      if (process.env.NEXT_PUBLIC_FARMLINK_DEMO_MODE === "true") {
        saveDemoListing({
          crop: draft.crop,
          variety: draft.variety,
          grade: draft.quality_grade,
          description: draft.description,
          cultivationMethod: draft.cultivation_method,
          harvestDate: draft.harvest_date,
          packaging: draft.packaging,
          shelfLifeDays: Number(draft.shelf_life_days),
          availableFrom: draft.available_from,
          availableUntil: draft.available_until,
          location: draft.location,
          quantity: Number(draft.quantity),
          unit: draft.unit,
          pricePerUnit: Number(draft.price_per_unit),
          status: "active",
        });
      } else {
        const response = await fetch("/api/farmer/listings", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({
            ...draft,
            quantity: Number(draft.quantity),
            price_per_unit: Number(draft.price_per_unit),
            shelf_life_days: Number(draft.shelf_life_days),
            available_from: draft.available_from,
            available_until: draft.available_until || null,
            status: "active",
          }),
        });
        const body = await response.json();
        if (!response.ok) throw new Error(body.error ?? "Unable to publish listing.");
      }

      setPublished(true);
      const reply = "Your listing has been created and is now visible to buyers.";
      addMessage("assistant", reply);
      speak(reply);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to publish listing.");
    } finally {
      setProcessing(false);
    }
  }

  function reset() {
    stopListening();
    window.speechSynthesis?.cancel();
    setSpeaking(false);
    setMessages([
      {
        id: "welcome-reset",
        role: "assistant",
        text: welcomeMessage(language),
      },
    ]);
    setDraft(emptyDraft);
    setText("");
    setPublished(false);
    setEditing(false);
    setError("");
  }

  return (
    <main className="voice-assistant-page">
      <header className="voice-assistant-header">
        <div>
          <Link href="/" className="back-link">← Dashboard</Link>
          <p className="eyebrow">FARMLINK VOICE ASSISTANT</p>
          <h1>{language === "kn-IN" ? "ನಿಮ್ಮ ಬೆಳೆಯ ವಿವರಗಳನ್ನು ತಿಳಿಸಿ" : language === "hi-IN" ? "अपनी फसल के बारे में बताएं" : "Tell us about your crop"}</h1>
          <p>{language === "kn-IN" ? "ಮಾತನಾಡಿ ಅಥವಾ ಟೈಪ್ ಮಾಡಿ. ನಿಮ್ಮ ಮಾರುಕಟ್ಟೆ ಪಟ್ಟಿಯನ್ನು ಸಿದ್ಧಪಡಿಸಲು ಸಹಾಯ ಮಾಡುತ್ತೇವೆ." : language === "hi-IN" ? "बोलें या टाइप करें। हम आपकी फसल की लिस्टिंग तैयार करेंगे।" : "Speak or type naturally. We’ll collect the details and create your marketplace listing."}</p>
        </div>
        <Link className="secondary-button" href="/listings">{language === "kn-IN" ? "ನನ್ನ ಪಟ್ಟಿಗಳು" : language === "hi-IN" ? "मेरी लिस्टिंग" : "My listings"}</Link>
      </header>

      <section className="voice-assistant-layout">
        <div className="voice-chat-card">
          <div className="voice-toolbar">
            <label>
              {language === "kn-IN" ? "ಭಾಷೆ" : language === "hi-IN" ? "भाषा" : "Language"}
              <select value={language} onChange={(event) => {
                const nextLanguage = event.target.value;
                setLanguage(nextLanguage);
                if (messages.length === 1 && messages[0].role === "assistant"
                  && Object.values(draft).every((value) => !String(value).trim())) {
                  setMessages([{ id: "welcome-language", role: "assistant", text: welcomeMessage(nextLanguage) }]);
                }
              }} disabled={listening || processing}>
                {languages.map((item) => <option value={item.code} key={item.code}>{item.name}</option>)}
              </select>
            </label>
            <button
              type="button"
              className="voice-toggle"
              onClick={() => {
                setVoiceEnabled((value) => {
                  if (value) window.speechSynthesis?.cancel();
                  return !value;
                });
              }}
            >
              {voiceEnabled ? <Volume2 size={18} /> : <VolumeX size={18} />}
              {language === "kn-IN" ? "ಧ್ವನಿ ಉತ್ತರಗಳು" : language === "hi-IN" ? "आवाज़ में जवाब" : "Voice replies"}
            </button>
          </div>

          <div className="conversation" aria-live="polite">
            {messages.map((message) => (
              <div className={`chat-message ${message.role}`} key={message.id}>
                <span>{message.role === "assistant" ? "FarmLink" : "You"}</span>
                <p>{message.text}</p>
              </div>
            ))}
            {processing && (
              <div className="chat-message assistant thinking">
                <span>FarmLink</span>
                <p>Preparing your next question…</p>
              </div>
            )}
            <div ref={chatEnd} />
          </div>

          {language === "kn" && (
            <div className={kannadaSpeechReady ? "notice success" : "notice error"} role="status">
              {kannadaSpeechReady
                ? "ಕನ್ನಡ ಧ್ವನಿ ಗುರುತಿಸುವಿಕೆ ಸಿದ್ಧವಾಗಿದೆ. ಧ್ವನಿಯನ್ನು ನಿಲ್ಲಿಸಿದ ನಂತರ ಬರಹವನ್ನು ಪರಿಶೀಲಿಸಿ."
                : "ಕನ್ನಡ ಧ್ವನಿ ಮಾದರಿ ಇನ್ನೂ ಸಿದ್ಧವಾಗಿಲ್ಲ. ai-service/setup-kannada-asr.sh ಚಲಾಯಿಸಿ."}
            </div>
          )}

          <div className="voice-control">
            <div className={`voice-pulse ${listening ? "active" : ""}`}>
              <button
                type="button"
                className="microphone-button"
                onClick={listening ? stopListening : () => void startListening()}
                disabled={processing}
                aria-label={listening ? "Stop recording" : "Start microphone"}
                title={listening ? "Stop recording and transcribe" : "Start speaking"}
              >
                {listening ? <Square fill="currentColor" size={29} /> : <Mic size={34} />}
              </button>
            </div>
            <strong>
              {listening
                ? recordingMode === "backend"
                  ? language === "kn" ? "ಕನ್ನಡದಲ್ಲಿ ಮಾತನಾಡಿ… ನಿಲ್ಲಿಸಿದ ನಂತರ ಬರಹ ಬರುತ್ತದೆ" : "Recording… tap Stop to transcribe"
                  : "Listening… speak naturally"
                : speaking ? "Speaking…" : language === "kn" ? "ಮಾತನಾಡಲು ಮೈಕ್ ಒತ್ತಿ" : "Tap the microphone to speak"}
            </strong>
            <small>
              {recordingMode === "backend"
                ? language === "kn"
                  ? "ನಿಮ್ಮ ಮಾತು ಬರಹವಾಗಿ ಕೆಳಗೆ ಕಾಣಿಸುತ್ತದೆ. ಕಳುಹಿಸುವ ಮೊದಲು ಬೇಕಾದರೆ ತಿದ್ದುಪಡಿ ಮಾಡಿ."
                  : "Your audio is transcribed locally when you stop recording."
                : language === "kn"
                  ? "ಗುರುತಿಸಿದ ಪದಗಳನ್ನು ಕಳುಹಿಸುವ ಮೊದಲು ತಿದ್ದಬಹುದು."
                  : "Your recognized words appear in the message box before you send them."}
            </small>
          </div>

          <form className="voice-text-form" onSubmit={(event) => void send(event)}>
            <input
              value={text}
              onChange={(event) => setText(event.target.value)}
              placeholder={language === "kn" ? "ಮಾತಿನ ಬರಹವನ್ನು ಇಲ್ಲಿ ತಿದ್ದಿ ಅಥವಾ ಉತ್ತರ ಟೈಪ್ ಮಾಡಿ…" : "Your speech transcript or typed answer…"}
              maxLength={1800}
              disabled={processing}
              aria-label="Your message"
            />
            <button className="primary-button" type="submit" disabled={!text.trim() || processing || listening}>
              <Send size={16} /> {language === "kn" ? "ಕಳುಹಿಸಿ" : "Send"}
            </button>
          </form>

          <div className="voice-actions">
            <button type="button" className="text-button" onClick={stopListening} disabled={!listening}>
              Stop recording
            </button>
            <button type="button" className="text-button" onClick={reset} disabled={processing}>
              Start over
            </button>
          </div>

          {error && <div className="notice error" role="alert">{error}</div>}
        </div>

        <aside className="listing-preview-card">
          <div className="preview-heading">
            <div>
              <p className="eyebrow">{language === "kn-IN" ? "ಪಟ್ಟಿಯ ಪೂರ್ವವೀಕ್ಷಣೆ" : language === "hi-IN" ? "लिस्टिंग का पूर्वावलोकन" : "LISTING PREVIEW"}</p>
              <h2>{draft.crop || (language === "kn-IN" ? "ನಿಮ್ಮ ಬೆಳೆಯ ಪಟ್ಟಿ" : language === "hi-IN" ? "आपकी फसल की लिस्टिंग" : "Your crop listing")}</h2>
            </div>
            {ready
              ? <span className="preview-ready">{language === "kn-IN" ? "ಪ್ರಕಟಿಸಲು ಸಿದ್ಧ" : language === "hi-IN" ? "प्रकाशित करने के लिए तैयार" : "Ready to publish"}</span>
              : <span className="preview-progress">{labels.length - 1 - missing.length}/{labels.length - 1} {language === "kn-IN" ? "ವಿವರಗಳು" : language === "hi-IN" ? "विवरण" : "details"}</span>}
          </div>

          {editing ? (
            <div className="preview-form">
              {localizedLabels.map(([key, label]) => (
                <label key={key}>
                  <span>{label}</span>
                  {key === "cultivation_method" ? (
                    <select
                      value={draft[key]}
                      onChange={(event) => setDraft((current) => ({ ...current, [key]: event.target.value }))}
                    >
                      <option value="">Select</option>
                      {["conventional", "natural", "organic", "integrated", "other"].map((value) => (
                        <option value={value} key={value}>{value}</option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type={
                        key.includes("date") || key.startsWith("available_")
                          ? "date"
                          : ["quantity", "price_per_unit", "shelf_life_days"].includes(key)
                            ? "number"
                            : "text"
                      }
                      min={["quantity", "price_per_unit", "shelf_life_days"].includes(key) ? "0" : undefined}
                      value={draft[key]}
                      onChange={(event) => setDraft((current) => ({ ...current, [key]: event.target.value }))}
                    />
                  )}
                </label>
              ))}
            </div>
          ) : (
            <div className="preview-details">
              {localizedLabels.map(([key, label]) => (
                <div key={key}>
                  <span>{label}</span>
                  <strong>{draft[key] || "Not yet provided"}</strong>
                </div>
              ))}
            </div>
          )}

          {!ready && (
            <p className="preview-note">
              Still needed: {missing.slice(0, 3).join(", ")}{missing.length > 3 ? ` and ${missing.length - 3} more` : ""}.
            </p>
          )}

          <div className="preview-actions">
            <button type="button" className="secondary-button" onClick={() => setEditing((value) => !value)}>
              {editing
                ? language === "kn-IN" ? "ಸಂಪಾದನೆ ಮುಗಿಸಿ" : language === "hi-IN" ? "संपादन पूरा" : "Done editing"
                : language === "kn-IN" ? "ವಿವರ ತಿದ್ದುಪಡಿ" : language === "hi-IN" ? "विवरण संपादित करें" : "Edit details"}
            </button>
            <button
              type="button"
              className="primary-button"
              onClick={() => void publish()}
              disabled={!ready || processing || published}
            >
              {published ? (language === "kn-IN" ? "ಪ್ರಕಟಿಸಲಾಗಿದೆ" : language === "hi-IN" ? "प्रकाशित" : "Published")
                : language === "kn-IN" ? "ದೃಢೀಕರಿಸಿ ಮತ್ತು ಪ್ರಕಟಿಸಿ"
                  : language === "hi-IN" ? "पुष्टि करें और प्रकाशित करें" : "Confirm & publish"}
            </button>
          </div>

          {published && (
            <p className="publish-success">
              {language === "kn-IN" ? "ಪಟ್ಟಿ ಯಶಸ್ವಿಯಾಗಿ ಸೃಷ್ಟಿಯಾಗಿದೆ." : language === "hi-IN" ? "लिस्टिंग सफलतापूर्वक बन गई।" : "Listing created successfully."} <Link href="/listings">{language === "kn-IN" ? "ನನ್ನ ಪಟ್ಟಿಗಳನ್ನು ನೋಡಿ" : language === "hi-IN" ? "मेरी लिस्टिंग देखें" : "View your listings"}</Link>
            </p>
          )}
        </aside>
      </section>
    </main>
  );
}
