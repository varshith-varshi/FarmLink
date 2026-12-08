import { NextResponse } from "next/server";
import { getApiUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { jsonError } from "@/lib/validation";

export async function GET() {
  try {
    const current = await getApiUser(["farmer"]);
    if (!current) return jsonError("Farmer authentication required.", 401);

    const supabase = await createClient();
    const { data, error } = await supabase
      .from("quotations")
      .select("id,requirement_id,listing_id,buyer_id,farmer_id,quantity_kg,price_per_kg,message,status,created_at,updated_at,listing:produce_listings!quotations_listing_id_fkey(crop_name,variety)")
      .eq("farmer_id", current.user.id)
      .order("created_at", { ascending: false });

    if (error) return jsonError(error.message, 500);

    const listingIds = [...new Set((data ?? []).map((item) => item.listing_id))];
    const allocations = listingIds.length
      ? await supabase.from("supplier_allocations").select("listing_id").eq("farmer_id", current.user.id).in("listing_id", listingIds)
      : { data: [], error: null };
    if (allocations.error) return jsonError(allocations.error.message, 500);

    const buyerIds = [...new Set((data ?? []).map((item) => item.buyer_id))];
    const buyers = buyerIds.length
      ? await supabase.from("profiles").select("id,full_name").in("id", buyerIds)
      : { data: [], error: null };
    if (buyers.error) return jsonError(buyers.error.message, 500);

    const buyerNames = new Map((buyers.data ?? []).map((buyer) => [buyer.id, buyer.full_name]));
    const allocatedListingIds = new Set((allocations.data ?? []).map((item) => item.listing_id));

    return NextResponse.json({
      quotations: (data ?? []).map((quotation) => {
        const listing = Array.isArray(quotation.listing) ? quotation.listing[0] ?? null : quotation.listing;
        return {
          id: quotation.id,
          quantity: Number(quotation.quantity_kg),
          unit: "kg",
          unit_price: Number(quotation.price_per_kg),
          status: quotation.status,
          notes: quotation.message,
          created_at: quotation.created_at,
          buyer: { full_name: buyerNames.get(quotation.buyer_id) ?? "Buyer" },
          listing: listing ? { crop: listing.crop_name, variety: listing.variety, unit: "kg" } : null,
          order_exists: allocatedListingIds.has(quotation.listing_id),
        };
      }),
    });
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Unable to load quotations.", 500);
  }
}
