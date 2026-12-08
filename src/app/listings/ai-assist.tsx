"use client";

import { useEffect, useRef, useState } from "react";

type ListingFields = {
  crop?: string | null;
  quantity?: number | null;
  unit?: string | null;
  price_per_unit?: number | null;
  location?: string | null;
};
type Props = {
  onCrop: (crop: string) => void;
  onListing: (fields: ListingFields) => void;
};

export function AiAssist({ onCrop, onListing }: Props) {
  const audioRef = useRef<HTMLInputElement>(null);
  const imageRef = useRef<HTMLInputElement>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const [busy, setBusy] = useState<"voice" | "image" | null>(null);
  const [recording, setRecording] = useState(false);
  const [language, setLanguage] = useState("auto");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => () => {
    if (recorderRef.current?.state === "recording") recorderRef.current.stop();
    streamRef.current?.getTracks().forEach((track) => track.stop());
  }, []);

  async function submitFile(kind: "voice" | "image", file?: File) {
    if (!file) return;
    setBusy(kind);
    setError("");
    setMessage("");
    try {
      const data = new FormData();
      data.set(kind === "voice" ? "audio" : "image", file);
      if (kind === "voice") data.set("language", language);
      const response = await fetch(kind === "voice" ? "/api/ai/transcribe" : "/api/ai/recognize-crop", {
        method: "POST",
        body: data,
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "AI request failed.");
      if (kind === "voice") {
        const fields = result.listing as ListingFields | undefined;
        if (fields) onListing(fields);
        const languageName = result.language_name ?? result.language ?? "language unknown";
        const confidence = typeof result.language_probability === "number" ? result.language_probability : null;
        const confidenceLabel = confidence !== null ? ` · ${Math.round(confidence * 100)}% language confidence` : "";
        const forcedLabel = result.language_forced ? " (selected by you)" : " (automatic detection)";
        const lowConfidenceWarning = !result.language_forced && confidence !== null && confidence < 0.65
          ? " Language confidence is low. Select the language manually and record again."
          : "";
        const scriptWarning = typeof result.warning === "string" ? ` ${result.warning}` : "";
        setMessage(`Voice detected: ${languageName}${forcedLabel}${confidenceLabel}.${lowConfidenceWarning}${scriptWarning} Transcript: ${result.text ?? ""}. Review the fields before saving.`);
      } else {
        const crop = result.top_prediction?.crop as string | undefined;
        const confidence = Number(result.top_prediction?.confidence ?? 0);
        if (crop) onCrop(crop);
        setMessage(crop
          ? `Image suggestion: ${crop} (${Math.round(confidence * 100)}% model score). Confirm it before publishing. The model does not grade quality.`
          : "No crop suggestion could be generated.");
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "AI request failed.");
    } finally {
      setBusy(null);
    }
  }

  async function startRecording() {
    setError("");
    setMessage("");
    try {
      if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
        throw new Error("This browser does not support in-page audio recording. Choose an audio file instead.");
      }
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];
      const recorder = new MediaRecorder(stream);
      recorderRef.current = recorder;
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunksRef.current.push(event.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || "audio/webm" });
        const file = new File([blob], "farmlink-voice-listing.webm", { type: blob.type });
        void submitFile("voice", file);
      };
      recorder.start();
      setRecording(true);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to start microphone recording.");
    }
  }

  function stopRecording() {
    if (recorderRef.current?.state === "recording") recorderRef.current.stop();
    setRecording(false);
  }

  return <section className="ai-assist-card">
    <div><p className="eyebrow">FARMLINK AI ASSIST</p><h3>Create a listing faster</h3><p className="ai-assist-copy">Choose Kannada, Hindi, Telugu or English before speaking, or leave Auto detect selected. You can also scan a produce photo. Always review AI suggestions before saving.</p></div>
    <label className="form-field"><span>Spoken language</span><select value={language} onChange={(event) => setLanguage(event.target.value)} disabled={busy !== null || recording}><option value="auto">Auto detect</option><option value="kn">Kannada</option><option value="hi">Hindi</option><option value="te">Telugu</option><option value="en">English</option></select><small className="muted">For better accuracy, choose the language you are speaking.</small></label>
    <div className="ai-assist-actions">
      <input ref={audioRef} type="file" accept="audio/*" capture="user" hidden onChange={(event) => void submitFile("voice", event.target.files?.[0])}/>
      <input ref={imageRef} type="file" accept="image/*" capture="environment" hidden onChange={(event) => void submitFile("image", event.target.files?.[0])}/>
      <button type="button" className="secondary-button" disabled={busy !== null || recording} onClick={() => audioRef.current?.click()}>Choose audio file</button>
      <button type="button" className="secondary-button" disabled={busy !== null} onClick={() => recording ? stopRecording() : void startRecording()}>{recording ? "Stop and transcribe" : "Record voice listing"}</button>
      <button type="button" className="secondary-button" disabled={busy !== null || recording} onClick={() => imageRef.current?.click()}>{busy === "image" ? "Recognizing…" : "Recognize crop photo"}</button>
    </div>
    {busy === "voice" && <p className="ai-assist-message">Transcribing your recording…</p>}
    {recording && <p className="ai-assist-message">Recording… Select “Stop and transcribe” when finished.</p>}
    {message && <p className="ai-assist-message">{message}</p>}
    {error && <p className="ai-assist-error">{error}</p>}
  </section>;
}
