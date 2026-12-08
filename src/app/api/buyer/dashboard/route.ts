import { NextResponse } from "next/server";
import { getApiUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export async function GET() {
  try {
    const current = await getApiUser(["buyer"]);
    if (!current) return NextResponse.json({ error: "Buyer authentication required." }, { status: 401 });

    const supabase = await createClient();
    const [listingResult, listingCountResult, requirementResult, quotationResult, orderResult] = await Promise.all([
      supabase.from("produce_listings").select("id,crop,variety,quality_grade,quantity,unit,price_per_unit,location,available_from,available_until,status,created_at,updated_at").eq("status", "active").order("created_at", { ascending: false }).limit(6),
      supabase.from("produce_listings").select("id", { count: "exact", head: true }).eq("status", "active"),
      supabase.from("requirements").select("id,crop,quantity,unit,target_price,delivery_location,due_date,status,created_at").eq("buyer_id", current.user.id).order("created_at", { ascending: false }),
      supabase.from("quotations").select("id,listing_id,quantity,unit_price,status,created_at,updated_at,notes").eq("buyer_id", current.user.id).order("created_at", { ascending: false }),
      supabase.from("orders").select("id,status,total_amount,delivery_location,created_at,updated_at").eq("buyer_id", current.user.id).order("updated_at", { ascending: false }),
    ]);

    const { data: listings, error: listingError } = listingResult;
    const { data: requirements, error: requirementError } = requirementResult;
    const { data: quotations, error: quotationError } = quotationResult;
    const { data: orders, error: orderError } = orderResult;
    const errors = Object.fromEntries([
      ["listings", listingError?.message],
      ["listingCount", listingCountResult.error?.message],
      ["requirements", requirementError?.message],
      ["quotations", quotationError?.message],
      ["orders", orderError?.message],
    ].filter(([, message]) => message));

    return NextResponse.json({
      profile: current.profile,
      listings: listings ?? [],
      errors,
      metrics: {
        activeListings: listingCountResult.count ?? 0,
        openRequirements: requirements?.filter((item) => item.status === "open").length ?? 0,
        pendingQuotations: quotations?.filter((item) => ["sent", "negotiating"].includes(item.status)).length ?? 0,
        activeOrders: orders?.filter((item) => ["pending", "confirmed", "in_transit"].includes(item.status)).length ?? 0,
      },
      activities: [
        ...(quotations ?? []).slice(0, 4).map((item) => ({ type: "quotation", title: "Quotation update", body: `Your quotation is ${item.status}.`, created_at: item.updated_at ?? item.created_at })),
        ...(orders ?? []).slice(0, 4).map((item) => ({ type: "order", title: "Order update", body: `Order ${item.id.slice(0, 8)} is ${item.status.replace("_", " ")}.`, created_at: item.updated_at })),
      ].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 5),
    });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to load buyer dashboard." }, { status: 500 });
  }
}
