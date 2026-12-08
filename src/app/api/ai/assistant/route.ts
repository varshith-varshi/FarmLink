import { NextResponse } from "next/server";
import { getApiUser } from "@/lib/auth";

export const maxDuration = 90;

type ListingDraft = {
  crop?: string | null;
  variety?: string | null;
  quality_grade?: string | null;
  quantity?: unknown;
  unit?: unknown;
  price_per_unit?: unknown;
  location?: string | null;
};

const KNOWN_CROPS = [
  "mango", "tomato", "potato", "onion", "rice", "wheat", "banana", "apple",
  "orange", "grape", "chilli", "coconut", "coffee", "arecanut", "pepper",
  "bean", "maize", "corn", "sugarcane", "groundnut", "turmeric", "ginger",
  "garlic", "brinjal", "okra", "cauliflower", "cabbage", "papaya",
  "pineapple", "watermelon", "pomegranate",
];

const SYSTEM_PROMPT = `You are FarmLink AI, a practical assistant inside an agricultural B2B marketplace used by farmers in India.
Help farmers prepare produce listings, understand buyer enquiries, plan harvest/post-harvest handling, and think through crop-care questions.
Be concise, helpful, use simple language, and match the farmer's language where possible.
Never claim to have live mandi prices, live weather, current inventory, or buyer data. Do not invent market prices, pesticide doses, disease diagnoses, or guaranteed yields. For pricing questions, explain the factors to compare (local mandi rates, grade, season, transport, quantity) and ask for missing context rather than fabricating a rate.
If the farmer describes produce they want to list, extract only facts they explicitly gave into listing_draft. Do not guess missing price, quantity, crop, or location. Do not create or publish listings; only prepare a draft for the farmer to review.
For a listing draft, crop must be the generic crop name only (example: mango, not Alphonso mangoes); put cultivar names such as Alphonso in variety. quantity and price_per_unit must be JSON numbers or null, never strings. Use the unit exactly as given. Use JSON null, never the text "null".
Return ONLY valid JSON with this shape:
{"reply":"helpful answer to farmer","listing_draft":null}
or, when the farmer provided listing details:
{"reply":"brief explanation of extracted details and missing fields","listing_draft":{"crop":"mango","variety":"Alphonso","quality_grade":null,"quantity":80,"unit":"kg","price_per_unit":null,"location":"Kolar"}}
Use null for unknown fields. listing_draft may be null when the request is not about preparing a listing.`;

function cleanText(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const cleaned = value.trim();
  if (!cleaned || ["null", "none", "unknown", "n/a"].includes(cleaned.toLowerCase())) return null;
  return cleaned;
}

function cleanNumber(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) && value >= 0 ? value : null;
  if (typeof value !== "string" || ["null", "none", "unknown", "n/a"].includes(value.trim().toLowerCase())) return null;
  const match = value.replace(/,/g, "").match(/\d+(?:\.\d+)?/);
  return match ? Number(match[0]) : null;
}

function normalizeDraft(input: ListingDraft | null | undefined): ListingDraft | null {
  if (!input || typeof input !== "object") return null;
  const rawCrop = cleanText(input.crop)?.toLowerCase() ?? "";
  const crop = KNOWN_CROPS.find((name) => rawCrop.includes(name)) ?? cleanText(input.crop);
  const quantity = cleanNumber(input.quantity);
  const unitFromQuantity = typeof input.quantity === "string"
    ? input.quantity.match(/\b(kg|kgs|kilograms?|quintals?|qtl|mt|tonnes?|tons?)\b/i)?.[1]
    : null;
  const rawUnit = (cleanText(input.unit) ?? unitFromQuantity ?? "kg").toLowerCase();
  const unit = ["kgs", "kilogram", "kilograms"].includes(rawUnit) ? "kg"
    : ["qtl", "quintals"].includes(rawUnit) ? "quintal"
      : ["mt", "tonne", "tonnes", "ton", "tons"].includes(rawUnit) ? "MT"
        : rawUnit;
  return {
    crop,
    variety: cleanText(input.variety),
    quality_grade: cleanText(input.quality_grade),
    quantity,
    unit,
    price_per_unit: cleanNumber(input.price_per_unit),
    location: cleanText(input.location),
  };
}

export async function POST(request: Request) {
  try {
    const current = await getApiUser(["farmer"]);
    if (!current) return NextResponse.json({ error: "Farmer authentication required." }, { status: 401 });

    const body = await request.json() as { message?: unknown };
    const message = typeof body.message === "string" ? body.message.trim() : "";
    if (!message) return NextResponse.json({ error: "Type a question or describe produce you want to list." }, { status: 400 });
    if (message.length > 1800) return NextResponse.json({ error: "Keep your message under 1,800 characters." }, { status: 413 });

    const model = process.env.FARMLINK_OLLAMA_MODEL || "llama3.2:3b";
    const response = await fetch("http://127.0.0.1:11434/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(75_000),
      body: JSON.stringify({
        model,
        stream: false,
        format: "json",
        keep_alive: "10m",
        options: { temperature: 0.1, num_predict: 600 },
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user", content: message },
        ],
      }),
    });

    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      console.error("[FarmLink AI assistant] Ollama returned", response.status, detail.slice(0, 300));
      return NextResponse.json({ error: "The local AI model could not answer. Check that Ollama is running." }, { status: 503 });
    }

    const data = await response.json() as { message?: { content?: string } };
    let parsed: { reply?: unknown; listing_draft?: ListingDraft | null };
    try {
      parsed = JSON.parse(data.message?.content ?? "");
    } catch {
      console.error("[FarmLink AI assistant] Model returned invalid JSON");
      return NextResponse.json({ error: "The AI response was not in the expected format. Please try again." }, { status: 502 });
    }

    return NextResponse.json({
      reply: typeof parsed.reply === "string" ? parsed.reply : "I can help you prepare a listing or think through a farming question.",
      listing_draft: normalizeDraft(parsed.listing_draft),
      model,
      disclaimer: "AI suggestions can be wrong. Review all details before saving; FarmLink does not have live market-price or weather feeds.",
    });
  } catch (error) {
    const name = error instanceof Error ? error.name : "UnknownError";
    console.error("[FarmLink AI assistant] Request failed", name, error instanceof Error ? error.message : String(error));
    return NextResponse.json({
      error: name === "TimeoutError"
        ? "The local AI model took too long to respond. Try a shorter question."
        : "FarmLink AI could not reach the local Llama model. Make sure Ollama is running.",
    }, { status: 503 });
  }
}
