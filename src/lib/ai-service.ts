import { NextResponse } from "next/server";

const AI_SERVICE_URL = (process.env.FARMLINK_AI_SERVICE_URL ?? "http://127.0.0.1:8000").replace(/\/$/, "");

export async function callAiService(path: string, init: RequestInit) {
  const headers = new Headers(init.headers);
  if (process.env.FARMLINK_AI_SERVICE_TOKEN) {
    headers.set("Authorization", `Bearer ${process.env.FARMLINK_AI_SERVICE_TOKEN}`);
  }
  try {
    const timeoutMs = 120_000;
    const response = await fetch(`${AI_SERVICE_URL}${path}`, {
      ...init,
      headers,
      cache: "no-store",
      signal: AbortSignal.timeout(timeoutMs),
    });
    const body = await response.json().catch(() => ({ detail: "AI service returned an invalid response." }));
    if (!response.ok) {
      return NextResponse.json({ error: body.detail ?? "AI service request failed." }, { status: response.status });
    }
    return NextResponse.json(body);
  } catch (caught) {
    const name = caught instanceof Error ? caught.name : "UnknownError";
    const message = caught instanceof Error ? caught.message : String(caught);
    console.error("[FarmLink AI] upstream request failed", { path, name, message });
    const timedOut = name === "TimeoutError" || name === "AbortError";
    return NextResponse.json({
      error: timedOut
        ? "Transcription is taking longer than the allowed processing time. Try a shorter recording."
        : "FarmLink could not reach the AI service. Check that the AI service is running, then retry.",
      code: timedOut ? "AI_REQUEST_TIMEOUT" : "AI_SERVICE_UNREACHABLE",
    }, { status: timedOut ? 504 : 503 });
  }
}
