import { NextResponse } from "next/server";
import { getApiUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { jsonError } from "@/lib/validation";

const allowedStatuses = ["accepted", "rejected"] as const;
type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: Context) {
  try {
    const current = await getApiUser(["farmer"]);
    if (!current) return jsonError("Farmer authentication required.", 401);

    const body = await request.json() as { status?: string };
    if (!body.status || !allowedStatuses.includes(body.status as (typeof allowedStatuses)[number])) {
      return jsonError("Status must be accepted or rejected.");
    }

    const { id } = await context.params;
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("quotations")
      .update({ status: body.status, updated_at: new Date().toISOString() })
      .eq("id", id)
      .eq("farmer_id", current.user.id)
      .eq("status", "pending")
      .select("id,quantity_kg,price_per_kg,message,status,created_at,listing:produce_listings!quotations_listing_id_fkey(crop_name,variety)")
      .maybeSingle();

    if (error) return jsonError(error.message, 400);
    if (!data) return jsonError("Quotation was not found or has already been decided.", 409);

    const listing = Array.isArray(data.listing) ? data.listing[0] ?? null : data.listing;
    return NextResponse.json({
      quotation: {
        id: data.id,
        quantity: Number(data.quantity_kg),
        unit: "kg",
        unit_price: Number(data.price_per_kg),
        notes: data.message,
        status: data.status,
        created_at: data.created_at,
        listing: listing ? { crop: listing.crop_name, variety: listing.variety, unit: "kg" } : null,
        order_exists: false,
      },
    });
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Unable to update quotation.", 500);
  }
}
