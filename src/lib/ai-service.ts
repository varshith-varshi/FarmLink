import { NextResponse } from "next/server";

const AI_SERVICE_URL = (process.env.FARMLINK_AI_SERVICE_URL ?? "http://127.0.0.1:8000").replace(/\/$/, "");

export async function callAiService(path: string, init: RequestInit) {
  const headers = new Headers(init.headers);
  if (process.env.FARMLINK_AI_SERVICE_TOKEN) {
    headers.set("Authorization", `Bearer ${process.env.FARMLINK_AI_SERVICE_TOKEN}`);
  }
  try {
    const response = await fetch(`${AI_SERVICE_URL}${path}`, {
      ...init,
      headers,
      cache: "no-store",
      signal: AbortSignal.timeout(120_000),
    });
    const body = await response.json().catch(() => ({ detail: "AI service returned an invalid response." }));
    if (!response.ok) {
      return NextResponse.json({ error: body.detail ?? "AI service request failed." }, { status: response.status });
    }
    return NextResponse.json(body);
  } catch {
    return NextResponse.json({
      error: "FarmLink AI service is unavailable. Start the FastAPI service in ai-service/ and check FARMLINK_AI_SERVICE_URL.",
    }, { status: 503 });
  }
}
