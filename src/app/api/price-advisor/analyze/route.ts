import { NextResponse } from "next/server";
import { getApiUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { isDemoMode } from "@/lib/demo-mode";
import { analyzePrice, type PriceAdvisorInput, type PriceListing } from "@/lib/price-advisor";
import { getAgmarknetReference } from "@/lib/agmarknet";

export const maxDuration = 60;

const positiveNumber = (value: unknown) => {
  const number = typeof value === "number" ? value : Number(value);
  return Number.isFinite(number) && number > 0 ? number : null;
};

const readRule = (name: string, fallback: number, minimum: number, maximum: number) => {
  const parsed = Number(process.env[name]);
  return Number.isFinite(parsed) && parsed >= minimum && parsed <= maximum ? parsed : fallback;
};

const unitToKg: Record<string, number> = { kg: 1, quintal: 100, mt: 1000 };

function demoRows(value: unknown, fallbackState: string): PriceListing[] {
  if (!Array.isArray(value)) return [];
  return value.slice(0, 1000).flatMap((raw): PriceListing[] => {
    if (!raw || typeof raw !== "object") return [];
    const item = raw as Record<string, unknown>;
    const crop = String(item.crop ?? "").trim();
    const location = String(item.location ?? "").trim();
    const unit = String(item.unit ?? "kg").trim().toLowerCase();
    const factor = unitToKg[unit];
    const quantity = Number(item.quantity);
    const price = Number(item.pricePerUnit);
    if (
      !crop || !location || !factor ||
      item.status !== "active" ||
      !Number.isFinite(quantity) || quantity <= 0 ||
      !Number.isFinite(price) || price <= 0
    ) return [];

    const parts = location.split(",").map((part) => part.trim()).filter(Boolean);
    const state = parts.length > 1 ? parts[parts.length - 1] : fallbackState;
    const district = parts.length > 1 ? parts.slice(0, -1).join(", ") : location;
    const createdAt = typeof item.createdAt === "string" && Number.isFinite(Date.parse(item.createdAt))
      ? item.createdAt
      : new Date().toISOString();

    return [{
      id: String(item.id ?? ""),
      crop_name: crop,
      variety: String(item.variety ?? ""),
      grade: String(item.grade ?? ""),
      quantity_kg: quantity * factor,
      available_quantity_kg: quantity * factor,
      price_per_kg: price / factor,
      district,
      state,
      status: "active",
      created_at: createdAt,
    }];
  });
}

export async function POST(request: Request) {
  try {
    const demoMode = isDemoMode();
    if (!demoMode) {
      const current = await getApiUser(["farmer"]);
      if (!current) return NextResponse.json({ error: "Farmer authentication required." }, { status: 401 });
    }

    const body = await request.json() as Record<string, unknown>;
    const crop = typeof body.crop === "string" ? body.crop.trim() : "";
    const variety = typeof body.variety === "string" ? body.variety.trim() : "";
    const grade = typeof body.grade === "string" ? body.grade.trim() : "";
    const district = typeof body.district === "string" ? body.district.trim() : "";
    const state = typeof body.state === "string" ? body.state.trim() : "";
    const quantityKg = positiveNumber(body.quantityKg);
    const proposedPricePerKg = positiveNumber(body.proposedPricePerKg);

    if (!crop || crop.length > 80) return NextResponse.json({ error: "Enter a valid crop name (up to 80 characters)." }, { status: 400 });
    if (!grade || grade.length > 40) return NextResponse.json({ error: "Select or enter a quality grade." }, { status: 400 });
    if (!district || district.length > 80) return NextResponse.json({ error: "Enter your district." }, { status: 400 });
    if (!state || state.length > 80) return NextResponse.json({ error: "Enter your state." }, { status: 400 });
    if (!quantityKg || quantityKg > 100_000_000) return NextResponse.json({ error: "Enter a quantity greater than zero in kilograms." }, { status: 400 });
    if (!proposedPricePerKg || proposedPricePerKg > 10_000_000) return NextResponse.json({ error: "Enter a proposed price greater than zero per kg." }, { status: 400 });

    const input: PriceAdvisorInput = { crop, variety, grade, district, state, quantityKg, proposedPricePerKg };
    let comparableRows: PriceListing[] = [];

    if (demoMode) {
      comparableRows = demoRows(body.demoListings, state)
        .filter((row) => row.crop_name.toLocaleLowerCase("en-IN") === crop.toLocaleLowerCase("en-IN"));
    } else {
      const supabase = await createClient();
      const escapedCrop = crop.replace(/[\\%_]/g, (character) => `\\${character}`);
      const pageSize = 1000;
      const maxRows = 10_000;

      for (let offset = 0; offset < maxRows; offset += pageSize) {
        const { data, error } = await supabase
          .from("produce_listings")
          .select("id,crop_name,variety,grade,quantity_kg,available_quantity_kg,price_per_kg,district,state,status,created_at")
          .eq("status", "active")
          .gt("available_quantity_kg", 0)
          .ilike("crop_name", escapedCrop)
          .order("created_at", { ascending: false })
          .range(offset, offset + pageSize - 1);
        if (error) {
          console.error("[Price Advisor] Supabase query failed", error.message);
          return NextResponse.json({ error: "Unable to retrieve marketplace listings. Please try again." }, { status: 503 });
        }
        const rows = (data ?? []) as PriceListing[];
        comparableRows.push(...rows);
        if (rows.length < pageSize) break;
      }
    }

    const analysis = analyzePrice(comparableRows, input, {
      minComparables: readRule("PRICE_ADVISOR_MIN_COMPARABLES", 3, 3, 20),
      competitiveThresholdPct: readRule("PRICE_ADVISOR_COMPETITIVE_THRESHOLD_PCT", 5, 1, 20),
      premiumUpliftPct: readRule("PRICE_ADVISOR_PREMIUM_UPLIFT_PCT", 10, 1, 50),
      quickSaleDiscountPct: readRule("PRICE_ADVISOR_QUICK_SALE_DISCOUNT_PCT", 5, 1, 30),
      highSupplyCount: readRule("PRICE_ADVISOR_HIGH_SUPPLY_COUNT", 10, 5, 100),
    });
    const externalMandi = analysis.sufficient ? null : await getAgmarknetReference({ ...input, variety });

    return NextResponse.json({
      ...analysis,
      externalMandi,
      source: demoMode
        ? "Active farmer listings stored in this browser's FarmLink demo workspace"
        : "Supabase active produce listings visible under the signed-in user's RLS policies",
      analyzedAt: new Date().toISOString(),
      recordsScanned: comparableRows.length,
      cappedAtScanLimit: !demoMode && comparableRows.length >= 10_000,
      benchmarkNote: "FarmLink asking prices and external wholesale mandi prices are independent benchmarks. AGMARKNET modal prices are wholesale reported values converted from ₹/quintal to ₹/kg; neither source guarantees a farmgate sale price.",
    });
  } catch (error) {
    console.error("[Price Advisor] Analysis failed", error instanceof Error ? error.message : String(error));
    return NextResponse.json({ error: "Price analysis could not be completed. Please retry." }, { status: 500 });
  }
}
