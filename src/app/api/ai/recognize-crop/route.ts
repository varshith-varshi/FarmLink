import { NextResponse } from "next/server";
import { getApiUser } from "@/lib/auth";
import { isDemoMode } from "@/lib/demo-mode";
import { callAiService } from "@/lib/ai-service";

export const maxDuration = 120;

export async function POST(request: Request) {
  try {
    if (!isDemoMode()) {
      const current = await getApiUser(["farmer"]);
      if (!current) return NextResponse.json({ error: "Farmer authentication required." }, { status: 401 });
    }
    const form = await request.formData();
    const image = form.get("image");
    if (!(image instanceof File)) return NextResponse.json({ error: "Choose a produce image first." }, { status: 400 });
    if (image.size === 0 || image.size > 10 * 1024 * 1024) return NextResponse.json({ error: "Image must be between 1 byte and 10 MB." }, { status: 413 });
    const forwarded = new FormData();
    forwarded.set("image", image, image.name || "produce.jpg");
    return callAiService("/recognize-crop", { method: "POST", body: forwarded });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to recognize crop." }, { status: 500 });
  }
}
