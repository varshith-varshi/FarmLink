import { NextResponse } from "next/server";
import { getApiUser } from "@/lib/auth";
import { isDemoMode } from "@/lib/demo-mode";
import { extractKannadaListing, nextKannadaListingQuestion } from "@/lib/kannada-listing";

export const maxDuration = 90;

type ListingDraft = {
  crop?: string | null;
  variety?: string | null;
  quality_grade?: string | null;
  quantity?: unknown;
  unit?: unknown;
  price_per_unit?: unknown;
  location?: string | null;
  description?: string | null;
  cultivation_method?: string | null;
  harvest_date?: string | null;
  packaging?: string | null;
  shelf_life_days?: unknown;
  available_from?: string | null;
  available_until?: string | null;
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
When the user is creating a listing, inspect the existing draft and conversation. Extract corrections and every fact explicitly stated by the farmer; retain existing values unless the farmer corrects them. Ask exactly one short, clear question for the next missing field. Never invent values or dates. Collect crop, variety, quality grade, quantity, unit, price per unit, location, description, cultivation method, harvest date, packaging, shelf life, and availability from. Availability until is optional and may be null.
Return ONLY valid JSON with this shape:
{"reply":"helpful answer or one next question","listing_draft":{"crop":null,"variety":null,"quality_grade":null,"quantity":null,"unit":null,"price_per_unit":null,"location":null,"description":null,"cultivation_method":null,"harvest_date":null,"packaging":null,"shelf_life_days":null,"available_from":null,"available_until":null}}
Use null for unknown fields. listing_draft may be null only when the request is unrelated to creating or editing a listing.`;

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
  const rawUnit = (cleanText(input.unit) ?? unitFromQuantity)?.toLowerCase() ?? null;
  const unit = rawUnit
    ? ["kgs", "kilogram", "kilograms", "kilo", "kilos"].includes(rawUnit) ? "kg"
      : ["qtl", "quintals"].includes(rawUnit) ? "quintal"
        : ["mt", "tonne", "tonnes", "ton", "tons"].includes(rawUnit) ? "MT"
          : rawUnit
    : null;
  return {
    crop,
    variety: cleanText(input.variety),
    quality_grade: cleanText(input.quality_grade),
    quantity,
    unit,
    price_per_unit: cleanNumber(input.price_per_unit),
    location: cleanText(input.location),
    description: cleanText(input.description),
    cultivation_method: cleanText(input.cultivation_method)?.toLowerCase() ?? null,
    harvest_date: cleanText(input.harvest_date),
    packaging: cleanText(input.packaging),
    shelf_life_days: cleanNumber(input.shelf_life_days),
    available_from: cleanText(input.available_from),
    available_until: cleanText(input.available_until),
  };
}

const LISTING_QUESTIONS: Record<string, Array<[keyof ListingDraft, string]>> = {
  en: [
    ["crop", "What crop would you like to sell?"],
    ["variety", "Which variety do you have?"],
    ["quality_grade", "What quality grade should I mention?"],
    ["quantity", "How much produce do you have available?"],
    ["unit", "Which unit should I use: kilograms, quintals, tonnes, or something else?"],
    ["price_per_unit", "What price are you expecting per unit?"],
    ["location", "Where is the produce located?"],
    ["description", "How would you describe the produce to buyers?"],
    ["cultivation_method", "Was it grown conventionally, naturally, organically, or using integrated methods?"],
    ["harvest_date", "When was it harvested?"],
    ["packaging", "How will the produce be packaged?"],
    ["shelf_life_days", "How many days do you expect it to stay fresh after harvest?"],
    ["available_from", "From which date will it be available for buyers?"],
  ],
  hi: [
    ["crop", "आप कौन-सी फसल बेचना चाहते हैं?"],
    ["variety", "इसकी कौन-सी किस्म है?"],
    ["quality_grade", "इसकी गुणवत्ता ग्रेड क्या है?"],
    ["quantity", "आपके पास कितनी मात्रा उपलब्ध है?"],
    ["unit", "किस इकाई का उपयोग करूँ—किलोग्राम, क्विंटल या टन?"],
    ["price_per_unit", "आप प्रति इकाई कितना मूल्य चाहते हैं?"],
    ["location", "फसल किस स्थान पर है?"],
    ["description", "आप खरीदारों को अपनी फसल के बारे में क्या बताना चाहेंगे?"],
    ["cultivation_method", "इसे किस तरीके से उगाया गया—पारंपरिक, प्राकृतिक, जैविक या एकीकृत?"],
    ["harvest_date", "इसकी कटाई किस तारीख को हुई?"],
    ["packaging", "इसकी पैकिंग कैसे होगी?"],
    ["shelf_life_days", "कटाई के बाद यह कितने दिनों तक ताज़ा रहेगा?"],
    ["available_from", "यह खरीदारों के लिए किस तारीख से उपलब्ध होगा?"],
  ],
  kn: [
    ["crop", "ನೀವು ಯಾವ ಬೆಳೆಯನ್ನು ಮಾರಾಟ ಮಾಡಲು ಬಯಸುತ್ತೀರಿ?"],
    ["variety", "ಯಾವ ತಳಿ ಇದೆ?"],
    ["quality_grade", "ಬೆಳೆಯ ಗುಣಮಟ್ಟದ ದರ್ಜೆ ಯಾವುದು?"],
    ["quantity", "ಎಷ್ಟು ಪ್ರಮಾಣದ ಬೆಳೆ ಲಭ್ಯವಿದೆ?"],
    ["unit", "ಯಾವ ಅಳತೆಯ ಘಟಕ ಬಳಸಬೇಕು—ಕೆಜಿ, ಕ್ವಿಂಟಾಲ್ ಅಥವಾ ಟನ್?"],
    ["price_per_unit", "ಪ್ರತಿ ಘಟಕಕ್ಕೆ ಎಷ್ಟು ಬೆಲೆ ನಿರೀಕ್ಷಿಸುತ್ತೀರಿ?"],
    ["location", "ಬೆಳೆ ಯಾವ ಸ್ಥಳದಲ್ಲಿದೆ?"],
    ["description", "ಖರೀದಿದಾರರಿಗೆ ಬೆಳೆಯ ಬಗ್ಗೆ ಹೇಗೆ ವಿವರಿಸುತ್ತೀರಿ?"],
    ["cultivation_method", "ಯಾವ ವಿಧಾನದಲ್ಲಿ ಬೆಳೆದಿದ್ದೀರಿ—ಸಾಂಪ್ರದಾಯಿಕ, ನೈಸರ್ಗಿಕ, ಸಾವಯವ ಅಥವಾ ಸಮಗ್ರ ಕೃಷಿ?"],
    ["harvest_date", "ಬೆಳೆಯನ್ನು ಯಾವ ದಿನಾಂಕದಂದು ಕೊಯ್ಲು ಮಾಡಲಾಗಿದೆ?"],
    ["packaging", "ಬೆಳೆಯನ್ನು ಹೇಗೆ ಪ್ಯಾಕ್ ಮಾಡುತ್ತೀರಿ?"],
    ["shelf_life_days", "ಕೊಯ್ಲಿನ ನಂತರ ಎಷ್ಟು ದಿನ ಬೆಳೆ ತಾಜಾವಾಗಿರುತ್ತದೆ?"],
    ["available_from", "ಯಾವ ದಿನಾಂಕದಿಂದ ಖರೀದಿದಾರರಿಗೆ ಬೆಳೆ ಲಭ್ಯವಾಗುತ್ತದೆ?"],
  ],
};

function nextListingQuestion(draft: ListingDraft, language: string): string {
  const questions = LISTING_QUESTIONS[language] ?? LISTING_QUESTIONS.en;
  const missing = questions.find(([key]) => {
    const value = draft[key];
    return value === null || value === undefined || String(value).trim() === "";
  });
  return missing?.[1] ?? (language === "kn"
    ? "ಪಟ್ಟಿಯ ವಿವರಗಳನ್ನು ಸಂಗ್ರಹಿಸಿದ್ದೇನೆ. ದಯವಿಟ್ಟು ಪರಿಶೀಲಿಸಿ ಪ್ರಕಟಿಸಲು ದೃಢೀಕರಿಸಿ."
    : language === "hi"
      ? "लिस्टिंग का विवरण तैयार है। कृपया जाँचकर प्रकाशित करने की पुष्टि करें।"
      : "I’ve collected the listing details. Please review the preview and choose Edit details or Confirm & publish.");
}

function detectAssistantLanguage(value: unknown, message: string): string {
  if (value === "hi" || value === "kn" || value === "en") return value;
  if (/[\u0C80-\u0CFF]/.test(message)) return "kn";
  if (/[\u0900-\u097F]/.test(message)) return "hi";
  return "en";
}

function hasListingIntent(value: string): boolean {
  return /\b(sell|selling|for sale|list|listing|marketplace|put .* market|offer .* sale)\b/i.test(value);
}

function extractExplicitUnit(value: string): string | null {
  const match = value.match(/\b(kg|kgs|kilo(?:gram)?s?|quintals?|qtl|mt|tonnes?|tons?|grams?|g|crates?|bags?|boxes?|pieces?|bunches?)\b/i);
  if (!match) return null;
  const raw = match[1].toLowerCase();
  if (["kg", "kgs", "kilo", "kilos", "kilogram", "kilograms"].includes(raw)) return "kg";
  if (["qtl", "quintals"].includes(raw)) return "quintal";
  if (["mt", "tonne", "tonnes", "ton", "tons"].includes(raw)) return "MT";
  if (["g", "gram", "grams"].includes(raw)) return "g";
  return raw;
}

export async function POST(request: Request) {
  try {
    if (!isDemoMode()) {
      const current = await getApiUser(["farmer"]);
      if (!current) return NextResponse.json({ error: "Farmer authentication required." }, { status: 401 });
    }

    const body = await request.json() as { message?: unknown; conversation?: unknown; listing_draft?: ListingDraft | null; mode?: unknown; language?: unknown };
    const message = typeof body.message === "string" ? body.message.trim() : "";
    if (!message) return NextResponse.json({ error: "Type a question or describe produce you want to list." }, { status: 400 });
    if (message.length > 1800) return NextResponse.json({ error: "Keep your message under 1,800 characters." }, { status: 413 });

    const model = process.env.FARMLINK_OLLAMA_MODEL || "llama3.2:3b";
    const conversation = Array.isArray(body.conversation)
      ? body.conversation.slice(-12).flatMap((item) => {
          if (!item || typeof item !== "object") return [];
          const value = item as { role?: unknown; content?: unknown };
          return (value.role === "assistant" || value.role === "user" || value.role === "farmer") && typeof value.content === "string"
            ? [{ role: value.role === "farmer" ? "user" : value.role, content: value.content.slice(0, 1800) }]
            : [];
        })
      : [];
    const existingDraft = normalizeDraft(body.listing_draft);
    const selectedLanguage = detectAssistantLanguage(body.language, message);
    if (body.mode === "listing_assistant" && selectedLanguage === "kn") {
      const extracted = extractKannadaListing(message);
      const mergedDraft: ListingDraft = { ...(existingDraft ?? {}), ...extracted };
      const hasPriorDetails = Object.values(existingDraft ?? {}).some(
        (value) => value !== null && value !== undefined && String(value).trim() !== "",
      );
      const hasExtractedDetails = Object.values(extracted).some(
        (value) => value !== null && value !== undefined && String(value).trim() !== "",
      );
      const hasKannadaListingIntent = /ಮಾರಾಟ|ಮಾರಲು|ಮಾರಬೇಕು|ಮಾರಾಟಕ್ಕೆ|ಲಿಸ್ಟಿಂಗ್|ಬೆಳೆ|ಬೆಳೆ ಇದೆ|ಸೇಲ್/i.test(message);
      const started = hasPriorDetails || hasExtractedDetails || hasKannadaListingIntent;
      const mergedKannadaDraft = {
        ...mergedDraft,
        quantity: cleanNumber(mergedDraft.quantity),
        unit: cleanText(mergedDraft.unit),
        price_per_unit: cleanNumber(mergedDraft.price_per_unit),
        shelf_life_days: cleanNumber(mergedDraft.shelf_life_days),
      };
      const reply = started
        ? nextKannadaListingQuestion(mergedKannadaDraft)
        : "ನಮಸ್ಕಾರ! ಫಾರ್ಮ್‌ಲಿಂಕ್‌ಗೆ ಸ್ವಾಗತ. ಯಾವ ಬೆಳೆ ಮಾರಾಟ ಮಾಡಲು ಬಯಸುತ್ತೀರಿ?";
      return NextResponse.json({
        reply,
        listing_draft: mergedDraft,
        model: "kannada-rule-extractor",
        disclaimer: "ಧ್ವನಿ ಗುರುತಿಸುವಿಕೆಯಲ್ಲಿ ತಪ್ಪುಗಳಿರಬಹುದು. ಪ್ರಕಟಿಸುವ ಮೊದಲು ಪಟ್ಟಿಯಲ್ಲಿರುವ ವಿವರಗಳನ್ನು ಪರಿಶೀಲಿಸಿ.",
      });
    }

    const assistantContext = body.mode === "listing_assistant"
      ? `\n\nExisting listing draft (preserve it unless the farmer corrects a value):\n${JSON.stringify(existingDraft)}\nThis is an active listing conversation; return the complete merged listing_draft, not only changed fields.`
      : "";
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
          { role: "system", content: SYSTEM_PROMPT + assistantContext },
          ...conversation,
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

    const extractedDraft = normalizeDraft(parsed.listing_draft);
    const mergedDraft: ListingDraft | null = extractedDraft || existingDraft
      ? { ...(existingDraft ?? {}) }
      : null;
    if (mergedDraft && extractedDraft) {
      const target = mergedDraft as Record<string, unknown>;
      for (const [key, value] of Object.entries(extractedDraft)) {
        if (value !== null && value !== undefined && String(value).trim() !== "") target[key] = value;
      }
    }

    const farmerText = [
      ...conversation.filter((item) => item.role === "user").map((item) => item.content),
      message,
    ].join(" ");
    const assistantText = conversation.filter((item) => item.role === "assistant").map((item) => item.content).join(" ");
    if (mergedDraft && !existingDraft?.unit) {
      mergedDraft.unit = extractExplicitUnit(farmerText);
    }
    if (mergedDraft && !existingDraft?.price_per_unit && !/₹|\b(rupees?|rs\.?|inr|price|rate)\b/i.test(farmerText + " " + assistantText)) {
      mergedDraft.price_per_unit = null;
    }
    const mentionsDate = /\b(today|yesterday|tomorrow|next week|\d{1,2}[/-]\d{1,2}(?:[/-]\d{2,4})?|\d{4}-\d{2}-\d{2})\b/i.test(farmerText);
    const harvestContext = /\b(harvest|harvested|harvest date)\b/i.test(farmerText)
      || (mentionsDate && /\b(harvest|harvested|harvest date)\b/i.test(assistantText));
    const availabilityContext = /\b(available from|availability from|available starting|ready from|start date)\b/i.test(farmerText)
      || (mentionsDate && /\b(available from|availability|from which date|when will it be available)\b/i.test(assistantText));
    if (mergedDraft && !existingDraft?.harvest_date && !harvestContext) mergedDraft.harvest_date = null;
    if (mergedDraft && !existingDraft?.available_from && !availabilityContext) mergedDraft.available_from = null;

    const listingConversation = body.mode === "listing_assistant"
      && Boolean(mergedDraft?.crop || hasListingIntent([...conversation.map((item) => item.content), message].join(" ")));
    const assistantLanguage = detectAssistantLanguage(body.language, farmerText);
    const reply = listingConversation && mergedDraft
      ? nextListingQuestion(mergedDraft, assistantLanguage)
      : typeof parsed.reply === "string"
        ? parsed.reply
        : "I can help you prepare a listing or think through a farming question.";

    return NextResponse.json({
      reply,
      listing_draft: mergedDraft,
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
