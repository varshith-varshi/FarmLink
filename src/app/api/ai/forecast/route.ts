import { NextResponse } from "next/server";
import { getApiUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { callAiService } from "@/lib/ai-service";
import { isDemoMode } from "@/lib/demo-mode";

const unitToKg: Record<string, number> = { kg: 1, quintal: 100, mt: 1000 };

export async function GET(request: Request) {
  try {
    const current = await getApiUser(["farmer"]);
    if (!current) return NextResponse.json({ error: "Farmer authentication required." }, { status: 401 });

    const params = new URL(request.url).searchParams;
    const crop = params.get("crop")?.trim();
    const unit = (params.get("unit")?.trim() || "kg").toLowerCase();
    const divisor = unitToKg[unit];
    if (!crop) return NextResponse.json({ error: "Enter a crop name to generate a demand forecast." }, { status: 400 });
    if (!divisor) return NextResponse.json({ error: "Choose kg, quintal or MT for the forecast unit." }, { status: 400 });

    const supabase = await createClient();
    const since = new Date();
    since.setMonth(since.getMonth() - 11, 1);

    const { data, error } = await supabase.from("quotations")
      .select("quantity_kg,created_at,status,listing:produce_listings!quotations_listing_id_fkey(crop_name)")
      .eq("farmer_id", current.user.id)
      .in("status", ["pending", "accepted"])
      .gte("created_at", since.toISOString());

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    const monthly = new Map<string, number>();
    const now = new Date();
    for (let offset = 11; offset >= 0; offset -= 1) {
      const point = new Date(now.getFullYear(), now.getMonth() - offset, 1);
      monthly.set(`${point.getFullYear()}-${String(point.getMonth() + 1).padStart(2, "0")}`, 0);
    }

    for (const row of data ?? []) {
      const relation = Array.isArray(row.listing) ? row.listing[0] : row.listing;
      if (relation?.crop_name?.toLowerCase() !== crop.toLowerCase()) continue;
      const period = row.created_at.slice(0, 7);
      if (monthly.has(period)) {
        monthly.set(period, (monthly.get(period) ?? 0) + Number(row.quantity_kg) / divisor);
      }
    }

    const observations = Array.from(monthly, ([period, demand]) => ({ period, demand }));
    return callAiService("/forecast", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ crop, unit, observations, horizon: 3 }),
    });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to forecast demand." }, { status: 500 });
  }
}


export async function POST(request: Request) {
  try {
    if (!isDemoMode()) {
      const current = await getApiUser(["farmer"]);
      if (!current) return NextResponse.json({ error: "Farmer authentication required." }, { status: 401 });
    }
    const body = await request.json() as { crop?: unknown; unit?: unknown; observations?: unknown };
    const crop = typeof body.crop === "string" ? body.crop.trim().slice(0, 80) : "";
    const unit = typeof body.unit === "string" ? body.unit.toLowerCase() : "kg";
    if (!crop) return NextResponse.json({ error: "Enter a crop name to generate a demand forecast." }, { status: 400 });
    if (!["kg", "quintal", "mt"].includes(unit)) return NextResponse.json({ error: "Choose kg, quintal or MT for the forecast unit." }, { status: 400 });
    if (!Array.isArray(body.observations) || body.observations.length > 24) return NextResponse.json({ error: "Forecast history is invalid." }, { status: 400 });
    const observations = body.observations.map((item) => {
      const row = item as { period?: unknown; demand?: unknown };
      const period = typeof row.period === "string" ? row.period : "";
      const demand = Number(row.demand);
      if (!/^\d{4}-\d{2}$/.test(period) || !Number.isFinite(demand) || demand < 0 || demand > 1_000_000_000) {
        throw new Error("Forecast observations contain an invalid month or quantity.");
      }
      return { period, demand };
    });
    return callAiService("/forecast", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ crop, unit: unit.toUpperCase() === "MT" ? "MT" : unit, observations, horizon: 3 }),
    });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to forecast demand." }, { status: 400 });
  }
}
