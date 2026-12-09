import { NextResponse } from "next/server";
import { getApiUser } from "@/lib/auth";
import { isDemoMode } from "@/lib/demo-mode";

export const maxDuration = 300;

const SERVICE_URL = (process.env.FARMLINK_AI_SERVICE_URL ?? "http://127.0.0.1:8000").replace(/\/$/, "");
const MAX_AUDIO_BYTES = 20 * 1024 * 1024;
const LANGUAGES = new Set([
  "as", "bn", "brx", "doi", "gu", "hi", "kn", "ks", "kok", "mai", "ml",
  "mni", "mr", "ne", "or", "pa", "sa", "sat", "sd", "ta", "te", "ur", "en",
]);

async function authorize() {
  if (isDemoMode()) return null;
  const current = await getApiUser(["farmer"]);
  return current ? null : NextResponse.json({ error: "Farmer authentication required." }, { status: 401 });
}

function serviceHeaders() {
  const token = process.env.FARMLINK_AI_SERVICE_TOKEN;
  if (!token) throw new Error("FARMLINK_AI_SERVICE_TOKEN is not configured.");
  return { Authorization: `Bearer ${token}` };
}

export async function GET() {
  const denied = await authorize();
  if (denied) return denied;
  try {
    const response = await fetch(`${SERVICE_URL}/speech-health`, {
      headers: serviceHeaders(),
      cache: "no-store",
      signal: AbortSignal.timeout(8_000),
    });
    const body = await response.json().catch(() => ({}));
    return NextResponse.json(body, { status: response.status, headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({
      ready: false,
      service_unavailable: true,
      error: "The local FarmLink AI service is offline. Start ai-service to enable regional-language voice insights.",
    }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}

export async function POST(request: Request) {
  const denied = await authorize();
  if (denied) return denied;

  try {
    const form = await request.formData();
    const audio = form.get("audio");
    const language = form.get("language");
    if (!(audio instanceof File)) {
      return NextResponse.json({ error: "Choose or record an audio file first." }, { status: 400 });
    }
    if (audio.size < 1 || audio.size > MAX_AUDIO_BYTES) {
      return NextResponse.json({ error: "Audio must be non-empty and no larger than 20 MB." }, { status: 413 });
    }
    if (typeof language !== "string" || !LANGUAGES.has(language)) {
      return NextResponse.json({ error: "Choose a supported Indian language." }, { status: 400 });
    }

    const upstreamForm = new FormData();
    upstreamForm.set("audio", audio, audio.name || "recording.webm");
    upstreamForm.set("language", language);

    const response = await fetch(`${SERVICE_URL}/transcribe`, {
      method: "POST",
      headers: serviceHeaders(),
      body: upstreamForm,
      cache: "no-store",
      signal: AbortSignal.timeout(300_000),
    });
    const body = await response.json().catch(() => ({ detail: "AI service returned an invalid response." }));
    if (!response.ok) {
      const error = typeof body.detail === "string" ? body.detail : "Regional-language processing failed.";
      return NextResponse.json({ error }, { status: response.status, headers: { "Cache-Control": "no-store" } });
    }
    return NextResponse.json(body, { headers: { "Cache-Control": "no-store" } });
  } catch (caught) {
    const message = caught instanceof Error ? caught.message : "Unknown error";
    const timedOut = caught instanceof Error && (caught.name === "TimeoutError" || caught.name === "AbortError");
    const tokenMissing = message.includes("FARMLINK_AI_SERVICE_TOKEN");
    console.error("[FarmLink voice insights] Request failed", { timedOut, tokenMissing, message: tokenMissing ? "missing service token" : message });
    return NextResponse.json({
      error: timedOut
        ? "Voice processing timed out. Try a shorter recording."
        : tokenMissing
          ? "The FarmLink AI service token is not configured."
          : "Could not reach the FarmLink AI service. Check that it is running.",
    }, { status: timedOut ? 504 : 503, headers: { "Cache-Control": "no-store" } });
  }
}
