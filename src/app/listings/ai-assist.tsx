"use client";

import { FormEvent, useRef, useState } from "react";

type ListingFields = {
  crop?: string | null;
  variety?: string | null;
  quality_grade?: string | null;
  quantity?: number | null;
  unit?: string | null;
  price_per_unit?: number | null;
  location?: string | null;
};

type Props = {
  onCrop?: (crop: string) => void;
  onListing?: (fields: ListingFields) => void;
};

const PROMPTS = [
  "Help me prepare a good mango listing.",
  "What details should buyers know before purchasing my produce?",
  "How should I compare prices before setting my selling price?",
];

export function AiAssist({ onCrop, onListing }: Props) {
  const imageRef = useRef<HTMLInputElement>(null);
  const [question, setQuestion] = useState("");
  const [reply, setReply] = useState("");
  const [draft, setDraft] = useState<ListingFields | null>(null);
  const [busy, setBusy] = useState<"chat" | "image" | null>(null);
  const [error, setError] = useState("");
  const [imageMessage, setImageMessage] = useState("");

  async function askAssistant(event?: FormEvent) {
    event?.preventDefault();
    const message = question.trim();
    if (!message || busy) return;
    setBusy("chat");
    setError("");
    setReply("");
    setDraft(null);
    try {
      const response = await fetch("/api/ai/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        cache: "no-store",
        body: JSON.stringify({ message }),
        signal: AbortSignal.timeout(80_000),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "FarmLink AI could not answer.");
      setReply(String(body.reply ?? ""));
      setDraft(body.listing_draft ?? null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "FarmLink AI could not answer.");
    } finally {
      setBusy(null);
    }
  }

  async function recognizePhoto(file?: File) {
    if (!file) return;
    setBusy("image");
    setError("");
    setImageMessage("");
    try {
      const data = new FormData();
      data.set("image", file);
      const response = await fetch("/api/ai/recognize-crop", {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        body: data,
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Crop photo recognition failed.");
      const crop = body.top_prediction?.crop as string | undefined;
      const confidence = Number(body.top_prediction?.confidence ?? 0);
      if (crop) {
        onCrop?.(crop);
        setImageMessage(`Photo suggestion: ${crop} (${Math.round(confidence * 100)}% model score). Check it before saving.`);
      } else {
        setImageMessage("No crop suggestion was found. Enter the crop name manually.");
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Crop photo recognition failed.");
    } finally {
      setBusy(null);
      if (imageRef.current) imageRef.current.value = "";
    }
  }

  return (
    <section className="ai-assist-card farm-ai-card">
      <div>
        <p className="eyebrow">FARMLINK AI</p>
        <h3>Ask your farming assistant</h3>
        <p className="ai-assist-copy">Get help preparing produce listings, answering buyer questions and planning what to check before selling. You can also ask it to turn a description into a listing draft.</p>
      </div>

      <div className="farm-ai-prompts">
        {PROMPTS.map((prompt) => (
          <button key={prompt} type="button" className="farm-ai-prompt" disabled={busy !== null} onClick={() => setQuestion(prompt)}>
            {prompt}
          </button>
        ))}
      </div>

      <div className="farm-ai-form">
        <label className="form-field">
          <span>Your question or produce details</span>
          <textarea
            rows={3}
            maxLength={1800}
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
            placeholder="Example: I have 80 kg of Alphonso mangoes in Kolar. Help me prepare a listing..."
          />
        </label>
        <div className="farm-ai-actions">
          <small>{question.length}/1800</small>
          <button className="primary-button" type="button" onClick={() => void askAssistant()} disabled={busy !== null || !question.trim()}>
            {busy === "chat" ? "Thinking…" : "Ask FarmLink AI"}
          </button>
        </div>
      </div>

      {busy === "chat" && <p className="ai-assist-message">FarmLink AI is thinking…</p>}
      {reply && <div className="farm-ai-answer"><strong>FarmLink AI</strong><p>{reply}</p></div>}
      {draft && (
        <div className="farm-ai-draft">
          <strong>Suggested listing draft</strong>
          <p>
            {[draft.crop, draft.quantity != null ? `${draft.quantity} ${draft.unit ?? ""}` : null,
              draft.price_per_unit != null ? `₹${draft.price_per_unit}/${draft.unit ?? ""}` : null,
              draft.location].filter(Boolean).join(" · ") || "Some listing details still need to be added."}
          </p>
          {onListing && <button type="button" className="secondary-button" onClick={() => onListing(draft)}>Use this draft in the form</button>}
        </div>
      )}

      {onCrop && <div className="farm-ai-photo">
        <input ref={imageRef} type="file" accept="image/*" capture="environment" hidden onChange={(event) => void recognizePhoto(event.target.files?.[0])} />
        <button type="button" className="secondary-button" disabled={busy !== null} onClick={() => imageRef.current?.click()}>
          {busy === "image" ? "Recognizing photo…" : "Identify crop from a photo"}
        </button>
        {imageMessage && <p className="ai-assist-message">{imageMessage}</p>}
      </div>}

      {error && <p className="ai-assist-error">{error}</p>}
      <small className="ai-data-note">Runs using the local Llama model on this computer. AI answers are guidance, not live mandi prices, weather reports or certified agronomy advice. Review every suggested listing before saving.</small>
    </section>
  );
}
