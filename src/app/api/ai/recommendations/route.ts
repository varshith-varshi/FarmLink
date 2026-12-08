import { NextResponse } from "next/server";
import { getApiUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { callAiService } from "@/lib/ai-service";

export async function GET(request: Request) {
  try {
    const current = await getApiUser(["buyer"]);
    if (!current) return NextResponse.json({ error: "Buyer authentication required." }, { status: 401 });
    const params = new URL(request.url).searchParams;
    const supabase = await createClient();
    const { data: listings, error } = await supabase
      .from("produce_listings")
      .select("id,crop,variety,quality_grade,quantity,unit,price_per_unit,location,farmer:profiles!farmer_id(full_name,business_name)")
      .eq("status", "active")
      .order("created_at", { ascending: false })
      .limit(100);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return callAiService("/recommendations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        listings: listings ?? [],
        crop: params.get("crop") || null,
        location: params.get("location") || null,
        quantity: params.has("quantity") ? Number(params.get("quantity")) : null,
        unit: params.get("unit") || null,
        max_price: params.has("maxPrice") ? Number(params.get("maxPrice")) : null,
      }),
    });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to generate recommendations." }, { status: 500 });
  }
}
