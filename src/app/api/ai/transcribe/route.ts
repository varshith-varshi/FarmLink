import { NextResponse } from "next/server";
import { getApiUser } from "@/lib/auth";
import { callAiService } from "@/lib/ai-service";

export const maxDuration = 120;

export async function POST(request: Request) {
  try {
    const current = await getApiUser(["farmer"]);
    if (!current) return NextResponse.json({ error: "Farmer authentication required." }, { status: 401 });
    const form = await request.formData();
    const audio = form.get("audio");
    if (!(audio instanceof File)) return NextResponse.json({ error: "Choose an audio recording first." }, { status: 400 });
    if (audio.size === 0 || audio.size > 25 * 1024 * 1024) return NextResponse.json({ error: "Audio must be between 1 byte and 25 MB." }, { status: 413 });
    const language = String(form.get("language") ?? "auto");
    const forwarded = new FormData();
    forwarded.set("audio", audio, audio.name || "recording.webm");
    forwarded.set("language", language);
    return callAiService("/transcribe", { method: "POST", body: forwarded });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to transcribe audio." }, { status: 500 });
  }
}
