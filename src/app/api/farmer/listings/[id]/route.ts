import { NextResponse } from "next/server";
import { getApiUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { listingFromDatabase, listingToDatabase } from "@/lib/listings";
import { jsonError } from "@/lib/validation";

type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: Context) {
  try {
    const current = await getApiUser(["farmer"]);
    if (!current) return jsonError("Farmer authentication required.", 401);
    const { id } = await context.params;
    const supabase = await createClient();

    const { data: existing, error: existingError } = await supabase
      .from("produce_listings")
      .select("quantity_kg,available_quantity_kg")
      .eq("id", id)
      .eq("farmer_id", current.user.id)
      .maybeSingle();
    if (existingError) return jsonError(existingError.message, 400);
    if (!existing) return jsonError("Listing not found.", 404);

    const payload = listingToDatabase(await request.json(), current.profile as unknown as Record<string, unknown>);
    const alreadyAllocated = Number(existing.quantity_kg) - Number(existing.available_quantity_kg);
    if (payload.quantity_kg < alreadyAllocated) {
      return jsonError("The new total quantity cannot be lower than the quantity already allocated to buyers.", 409);
    }

    const { data, error } = await supabase
      .from("produce_listings")
      .update({
        ...payload,
        available_quantity_kg: Math.max(0, payload.quantity_kg - alreadyAllocated),
      })
      .eq("id", id)
      .eq("farmer_id", current.user.id)
      .select("*")
      .single();
    if (error) return jsonError(error.message, 400);
    return NextResponse.json({ listing: listingFromDatabase(data as unknown as Record<string, unknown>) });
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Unable to update listing.", 400);
  }
}

export async function DELETE(_request: Request, context: Context) {
  try {
    const current = await getApiUser(["farmer"]);
    if (!current) return jsonError("Farmer authentication required.", 401);
    const { id } = await context.params;
    const supabase = await createClient();
    const { data: listing, error: listingError } = await supabase
      .from("produce_listings")
      .select("id,quantity_kg,available_quantity_kg")
      .eq("id", id)
      .eq("farmer_id", current.user.id)
      .maybeSingle();
    if (listingError) return jsonError(listingError.message, 400);
    if (!listing) return jsonError("Listing not found.", 404);
    if (Number(listing.quantity_kg) !== Number(listing.available_quantity_kg)) {
      return jsonError("This listing has buyer allocations and cannot be deleted. Mark it paused or sold instead.", 409);
    }
    const { error } = await supabase
      .from("produce_listings")
      .delete()
      .eq("id", id)
      .eq("farmer_id", current.user.id);
    if (error) return jsonError(error.message, 400);
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Unable to delete listing.", 400);
  }
}
